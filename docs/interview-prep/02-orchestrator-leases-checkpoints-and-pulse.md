# Question 02: How Queue Leases, Checkpoints & Rate-Limit Recovery Work

**Primary Sources:** [`src/runtime/orchestrator.ts`](../../src/runtime/orchestrator.ts), [`src/runtime/workers/durable-case-queue.ts`](../../src/runtime/workers/durable-case-queue.ts), [`src/core/db/database.ts`](../../src/core/db/database.ts)  
**Typical Interview Question:** *"What happens if the server crashes mid-audit, two workers try to run the same case, or your OpenAI/Gemini API hits a 429 rate limit after 2 out of 3 specialist agents already finished?"*

---

## 1. The Short Direct Answer (Say This First)

1. **No work is accepted only in memory:** Cases are saved to SQLite **before** running, and worker execution uses atomic SQLite **60-second expiring leases** renewed every **20 seconds** (`claimCase` / `renewCaseLease`). If a process crashes, its lease expires and another startup/worker recovers it.
2. **Completed agent stages are checkpointed cleanly:** Every completed specialist (`terms`, `fx`, `wire`, `anomaly`) and the Lead Auditor's delegation list (`__plan__`) are encrypted and saved to `case_checkpoints`. Retries or restarts **skip finished work**.
3. **429 rate limits pause instead of failing (`dead_letter`):** When `ProviderPauseError` fires, the case saves a `__pause_meta__` (`CHK-...`) checkpoint, moves to `paused_rate_limit`, and a global readiness pulse (`probeReadiness()`) auto-resumes only the remaining unfinished specialists when quota returns.

---

## 2. How Atomic Leases Prevent Duplicate Work (`claimCase` & `durable-case-queue.ts`)

In `src/runtime/workers/durable-case-queue.ts`:
- `CASE_LEASE_MS = 60_000` (60 seconds)
- `LEASE_RENEW_MS = 20_000` (heartbeat every 20 seconds)
- `MAX_CASE_ATTEMPTS` caps retries before `dead_letter`.

Inside `CorridorDatabase.claimCase` (`src/core/db/database.ts`):
- Opens an immediate write transaction (`BEGIN IMMEDIATE`) so two SQLite connections cannot claim simultaneously.
- Executes an atomic conditional `UPDATE cases ... WHERE`:
  - `attempt_count < MAX_CASE_ATTEMPTS`, AND
  - Either `status = 'queued'` (and `next_attempt_at` has arrived), **OR** `status = 'running' AND lease_expires_at <= now` (expired stale lease from a dead worker!).
- Increments `attempt_count`, sets `worker_id` + new `lease_expires_at`, appends a `case.queue.claim` event to `workspace_audit_log`, and `COMMIT`s atomically.

**Heartbeat & Lease Loss Guard:**
- While `runAttempt(workerId)` runs, a `setInterval` (`LEASE_RENEW_MS = 20_000`) calls `renewCaseLease(caseId, workerId)`.
- `renewCaseLease` succeeds (`changes === 1`) **only** if `status = 'running' AND worker_id = ? AND lease_expires_at > now`.
- If another worker reclaimed the case after a pause/GC stall, `leaseLost` flips `true` and completion/retries from the stale owner are rejected (`markCaseRetry` / `markCaseDeadLetter` / `saveAuditVerdict` check worker ownership + active lease).
- If `claimCase` returns `false`, `waitForExistingClaim` waits until either a persisted verdict appears or the existing lease expires.

---

## 3. Startup Recovery & Checkpoint Restoration (`initCorridorOrchestrator` & `runSingleCase`)

When Node starts (`initCorridorOrchestrator` in `src/runtime/orchestrator.ts`):
1. Calls `db.requeueInterruptedCases()`, resetting any orphaned `running` rows from a killed process cleanly back to `queued`.
2. Loads persisted cases, verdicts, and `paused_rate_limit` checkpoints into `CorridorState`.
3. Starts four background loops (`.unref()` so they don't block shutdown):
   - `startHotFolderWatcher` (`./data/inbox/`)
   - `startCaseQueueWorker` (`1s` poll for queued cases + invalidated approval timeouts)
   - `startRateLimitPulseWorker` (`10s` check on paused cases)
   - `startBackgroundSyncWorker`

Inside `runSingleCase` (`orchestrator.ts`):
- Loads encrypted `checkpoints` (`loadCaseCheckpoints`) and `savedPlan` (`loadCaseDelegationPlan` from `__plan__`) into `state.registerCase(...)`.
- Evaluates three clean paths:
  1. **All specialists checkpointed (`allSpecialistsCheckpointed`):** Skips Phase 0 & Phase 1 completely, restores specialist outputs into UI trace, and immediately publishes `"specialist.ready"` so only `AuditorAgent` Phase 2 runs!
  2. **Partial specialists checkpointed (`partialSpecialistsCheckpointed`):** Sets stage to `"specialists"`, marks completed roles `"done"` in trajectory, and publishes `"subagents.delegated"` with `savedPlan` — skipping Phase 0 Lead planning and running **only unfinished specialist roles**!
  3. **Fresh case:** Publishes `"case.queued"` so `AuditorAgent` (`onCaseQueuedPlan`) runs Phase 0 planning.

---

## 4. Rate-Limit Pause Checkpoints & Exponential Pulse Recovery

Why not just retry `case` attempts on HTTP `429`?
Because `MAX_CASE_ATTEMPTS` retries quickly exhaust in seconds under a 1-minute TPM/RPM quota window, throwing the case into `dead_letter` (red failure) and discarding finished agent work.

Instead:
1. When an agent hits `429`, `502`/`503`/`504`, timeout, or invalid key/model (`401`/`403`/`404`), `ProviderPauseError` bubbles cleanly out of `runAttempt`.
2. `runWithDurableCaseRetries` sees `error instanceof ProviderPauseError` and invokes `onPaused` (does **not** call `markCaseDeadLetter` or burn retry attempts).
3. `db.markCasePaused` updates `cases.status = 'paused_rate_limit'` and saves an encrypted `__pause_meta__` row in `case_checkpoints` with:
   - `checkpointId` (`CHK-<caseId>-<hex>`)
   - `reason` (`"rate_limit"` or `"provider_config"`)
   - `delegatedRoles` and `completedRoles`
   - `nextProbeAt` (`>= 30s` floor or `retryAfterMs`), `probeAttempts`
4. Every `10s`, `startRateLimitPulseWorker` calls `runRateLimitPulseTick`:
   - Finds `reason === "rate_limit"` cases whose `nextProbeAt <= now` (and `active === 0` so it never collides with running audits).
   - Calls `orchestrator.router.probeReadiness()` — a **single minimal `"OK"` (`maxOutputTokens: 16`) request shared across callers via `this.activeProbe`**, rather than spamming N checks for N paused cases.
   - **If `probe.ok === true`:** calls `resumePausedCase(caseId, "auto_pulse")`, emits `case.resumed`, clears pause metadata (keeping `__plan__` and finished specialist checkpoints intact!), and re-runs only remaining work.
   - **If still rate-limited:** bumps backoff exponentially from `30_000ms` (`30s`) up to `300_000ms` (`5m`): `Math.min(300_000, Math.max(probe.retryAfterMs ?? 30_000, 30_000 * 2 ** Math.min(4, attempts)))`.
   - **If `provider_config` (bad key/model):** stops auto-probing (`delayMs = 0`) and waits until the operator updates Settings (`POST /api/settings/provider`, which calls `resumeAllPausedCases("settings_change")`) or clicks **Resume now** (`POST /api/cases/[caseId]/run`).

---

## 5. Honest Trade-Offs to Mention

- `batchChain` serializes case execution **within one Node process** (`let batchChain = Promise.resolve()`) so parallel specialist agents within a single case don't overload free-tier LLM rate limits across 10 simultaneous cases.
- Leases coordinate processes sharing the same SQLite file on one host, **not** multiple machines across a network (for that, you swap SQLite leases for Postgres `SKIP LOCKED` / Redis + a separate worker queue).
