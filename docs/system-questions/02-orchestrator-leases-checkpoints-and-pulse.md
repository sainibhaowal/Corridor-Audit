# System Question 02: How Queue Leases, Checkpoints & Rate-Limit Recovery Work

**Primary Sources:** [`src/runtime/orchestrator.ts`](../../src/runtime/orchestrator.ts), [`src/runtime/workers/durable-case-queue.ts`](../../src/runtime/workers/durable-case-queue.ts), [`src/core/db/database.ts`](../../src/core/db/database.ts)  
**Question:** *"What happens if the server crashes mid-audit, two workers contend on the same case, or an upstream LLM provider hits a 429 rate limit after some specialist agents have already completed?"*

---

## 1. Direct System Answer

1. **Cases are persisted before scheduling:** Every uploaded or webhook-accepted case writes to SQLite first, and execution uses atomic SQLite **60-second expiring leases** renewed every **20 seconds** (`claimCase` / `renewCaseLease`). After a crash, leases expire and startup/queue workers recover remaining work.
2. **Completed agent stages are checkpointed in SQLite:** Each finished specialist (`terms`, `fx`, `wire`, `anomaly`) and the Lead Auditor's delegation list (`__plan__`) are encrypted and stored in `case_checkpoints`. Retries and restarts skip finished stages.
3. **`429` rate limits pause cleanly instead of sending cases to `dead_letter`:** On `ProviderPauseError`, the orchestrator writes a `__pause_meta__` (`CHK-...`) checkpoint, sets `status = 'paused_rate_limit'`, and runs a global readiness pulse (`probeReadiness()`) that auto-resumes only unfinished work when quota clears.

---

## 2. Atomic Leases & Duplicate-Execution Protection (`claimCase` & `durable-case-queue.ts`)

In `src/runtime/workers/durable-case-queue.ts`:
- `CASE_LEASE_MS = 60_000` (60 seconds)
- `LEASE_RENEW_MS = 20_000` (heartbeat every 20 seconds)
- `MAX_CASE_ATTEMPTS` bounds transient retries before moving to `dead_letter`.

Inside `CorridorDatabase.claimCase` (`src/core/db/database.ts`):
- Opens `BEGIN IMMEDIATE` so concurrent SQLite connections serialize write acquisition cleanly.
- Executes an atomic conditional `UPDATE cases ... WHERE`:
  - `attempt_count < MAX_CASE_ATTEMPTS`, AND
  - Either `status = 'queued'` (with `next_attempt_at` elapsed), **OR** `status = 'running' AND lease_expires_at <= now` (expired stale lease from a crashed process).
- Increments `attempt_count`, records `worker_id` + new `lease_expires_at`, appends `case.queue.claim` to `workspace_audit_log`, and commits atomically.

**Heartbeat & Lease Loss Guard:**
- While `runAttempt(workerId)` runs, a `setInterval` (`LEASE_RENEW_MS = 20_000`) calls `renewCaseLease(caseId, workerId)`.
- `renewCaseLease` succeeds (`changes === 1`) only if `status = 'running' AND worker_id = ? AND lease_expires_at > now`.
- If another worker reclaimed an expired lease after a long pause/stall, `leaseLost` becomes `true`, and `markCaseRetry`, `markCaseDeadLetter`, and `saveAuditVerdict` reject updates from the stale worker.
- If `claimCase` returns `false`, `waitForExistingClaim` waits until either the verdict persists or the active lease expires.

---

## 3. Startup Recovery & Checkpoint Restoration (`initCorridorOrchestrator` & `runSingleCase`)

On process startup (`initCorridorOrchestrator` in `src/runtime/orchestrator.ts`):
1. Calls `db.requeueInterruptedCases()`, resetting orphaned `running` cases from a terminated process back to `queued`.
2. Loads persisted cases, verdicts, and `paused_rate_limit` checkpoints into `CorridorState`.
3. Starts four background loops (`.unref()` so they never block process exit):
   - `startHotFolderWatcher` (`./data/inbox/`)
   - `startCaseQueueWorker` (`1s` poll for queued cases + invalidated approval expirations)
   - `startRateLimitPulseWorker` (`10s` check on due paused cases)
   - `startBackgroundSyncWorker`

Inside `runSingleCase` (`orchestrator.ts`):
- Loads encrypted `checkpoints` (`loadCaseCheckpoints`) and `savedPlan` (`loadCaseDelegationPlan` from `__plan__`) into `state.registerCase(...)`.
- Branches across three states:
  1. **All specialists checkpointed (`allSpecialistsCheckpointed`):** Skips Phase 0 & Phase 1 completely, restores finished specialist outputs into the trajectory, and immediately publishes `"specialist.ready"` so only `AuditorAgent` Phase 2 executes.
  2. **Partial specialists checkpointed (`partialSpecialistsCheckpointed`):** Sets stage to `"specialists"`, emits `"done"` for already-checkpointed specialists, and publishes `"subagents.delegated"` with `savedPlan` — skipping Phase 0 planning and running **only unfinished specialist roles**.
  3. **Fresh case:** Publishes `"case.queued"` so `AuditorAgent` (`onCaseQueuedPlan`) performs Phase 0 planning.

---

## 4. Rate-Limit Pause Checkpoints & Exponential Pulse Recovery

Retrying a case linearly on `429` quickly burns through `MAX_CASE_ATTEMPTS` within seconds against a 60-second TPM/RPM rate-limit bucket, dumping partially completed work into `dead_letter`.

Instead:
1. When an agent hits `429`, `502`/`503`/`504`, stream timeout, or auth/model config failure (`401`/`403`/`404`), `ProviderPauseError` propagates cleanly out of `runAttempt`.
2. `runWithDurableCaseRetries` catches `ProviderPauseError` and invokes `onPaused` instead of burning retry counts or marking `dead_letter`.
3. `db.markCasePaused` sets `cases.status = 'paused_rate_limit'` and persists an encrypted `__pause_meta__` row in `case_checkpoints`:
   - `checkpointId` (`CHK-<caseId>-<hex>`)
   - `reason` (`"rate_limit"` or `"provider_config"`)
   - `delegatedRoles` and `completedRoles`
   - `nextProbeAt` (`>= 30s` floor or upstream `retryAfterMs`), `probeAttempts`
4. Every `10s`, `startRateLimitPulseWorker` runs `runRateLimitPulseTick`:
   - Finds `reason === "rate_limit"` cases with `nextProbeAt <= now` when `active === 0`.
   - Calls `orchestrator.router.probeReadiness()` — a **single minimal `"OK"` (`maxOutputTokens: 16`) request coalesced across callers via `this.activeProbe`**.
   - **If `probe.ok`:** calls `resumePausedCase(caseId, "auto_pulse")`, emits `case.resumed`, clears pause metadata (keeping `__plan__` and completed specialist checkpoints intact), and resumes remaining work.
   - **If still throttled:** backs off exponentially from `30_000ms` (`30s`) up to `300_000ms` (`5m`): `Math.min(300_000, Math.max(probe.retryAfterMs ?? 30_000, 30_000 * 2 ** Math.min(4, attempts)))`.
   - **If `provider_config` (bad key/model):** halts auto-probing (`delayMs = 0`) until an operator updates Settings (`POST /api/settings/provider`, triggering `resumeAllPausedCases("settings_change")`) or clicks **Resume now** (`POST /api/cases/[caseId]/run`).

---

## 5. System Design Scope & Limits

- `batchChain` serializes case execution **inside one Node process** (`let batchChain = Promise.resolve()`) so parallel specialist agents within each case don't overload free-tier LLM quotas across multiple simultaneous uploads.
- SQLite leases coordinate processes sharing the same local database file on one host, rather than multi-host machines across a network (where PostgreSQL `FOR UPDATE SKIP LOCKED` or an external queue would replace SQLite claims).
