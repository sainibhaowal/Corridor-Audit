# 04 - The Mozaik Agent System: Three Parallel Specialists, Conditional Anomaly, Auditor

## 1. Infographic Agent Topology

![Mozaik 4+1 Agent Role Topology](./assets/mozaik-4plus1-topology.svg)

---

## 2. Why `@mozaik-ai/core@6.0.0`?

CorridorAudit creates five Mozaik agents on `@mozaik-ai/core` in a shared `CorridorState` (`RuntimeState`):
1. **Parallel specialist work:** Expected specialists run concurrently for one case and write to role-specific maps (`termsByCaseId`, `fxByCaseId`, `wireByCaseId`, `anomalyByCaseId`). This is in-process state, not durable distributed execution.
2. **Expected-role barrier:** `markRoleComplete()` releases the auditor after every specialist expected for that case reports completion.
3. **Breakpoint review:** The interception handler can pause a proposed action for a human decision. Auto-approval can also be configured; a pause is not a universal sign-off on every case.

---

## 3. Agent Roles and Tool Inventory

| Agent | Execution Mode | Tools Owned | Isolated State Slot |
| :--- | :--- | :--- | :--- |
| **`TermsAgent`** | Parallel | `get_invoice_record`, `verify_invoice_line_items`, `validate_iban_bic_format`, `compute_tax_withholding`, `evaluate_fee_clause` | `state.termsByCaseId` |
| **`FxBenchmarkAgent`** | Parallel | `fetch_ecb_mid_market_rate`, `normalize_currency_amount`, `compute_fx_spread_minor`, `benchmark_corridor_fees` | `state.fxByCaseId` |
| **`WireDetectiveAgent`** | Parallel | `parse_wire_record`, `detect_repair_and_lifting_fees`, `match_orphan_wire`, `reconcile_split_payments` | `state.wireByCaseId` |
| **`DuplicateAnomalyAgent`** | Conditional Parallel | `scan_duplicate_wires`, `check_vendor_bank_change`, `screen_corridor_compliance` (heuristic flags, not regulatory screening) | `state.anomalyByCaseId` |
| **`AuditorAgent`** | Lead Planner + Reactive Barrier | `delegate_subagents`, `rerun_specialist_agent`, `verify_settlement_balance`, `verify_citations_integrity`, `simulate_corridor_replay`, `finalize_settlement_action` | `state.auditByCaseId` |

---

## 4. Human-in-the-Loop Breakpoint State Machine

```mermaid
stateDiagram-v2
    [*] --> ParallelSpecialists: case.queued
    ParallelSpecialists --> ReactiveBarrier: All expected specialists finish
    ReactiveBarrier --> AuditorVerification: verify_settlement_balance + citations
    AuditorVerification --> CleanClose: Auditor recommends a clean action from supplied records
    AuditorVerification --> PausedAtGate: Risk detected OR Step-Every-Tool mode
    PausedAtGate --> CleanClose: Approve proposed action (may include a dispute draft)
    PausedAtGate --> SteeredRerun: Reject & Steer (humanOverrideNote injected)
    SteeredRerun --> CleanClose: Apply operator note to the next finalization call
    PausedAtGate --> Aborted: Stop Case
    CleanClose --> [*]
    Aborted --> [*]
```

---

## 5. Graceful Incomplete-Evidence & Data-Trust Finalization

Source files and webhook payloads from real payment processors or ERPs often omit fields (such as `bankAppliedRate`, `vendorIban`, `priorAccountRef`, `valueDate`, or `contractedChargeBearer`) or require only a subset of specialist agents (for example, same-currency wires skipping `FxBenchmarkAgent`).

- **No false failures on sparse records:** Specialists record `missingFields`, `assumptions`, and `warnings` inside their assessments rather than silently inventing unverified dates or asserting contract breaches without a contract clause. If a specialist completes without writing a structured slot on an active run, `TrajectoryObserver` synthesizes an incomplete fallback slot with a warning so the barrier advances to `AuditorAgent`.
- **Lead Auditor synthesis & `dataTrust`:** `computeCaseAuditNumbers` and `finalize_settlement_action` combine whichever specialist checks executed with deterministic fallbacks for skipped roles, attach a structured `dataTrust` object (`VERIFIED_OBSERVED`, `PARTIAL_WITH_ASSUMPTIONS`, or `UNVERIFIED_ESTIMATE`), force `EVIDENCE_INCOMPLETE` when core evidence is absent, and surface the exact gaps in the verdict card, Case Inspector, and TXT/CSV/PDF exports.
- **Provider vs. data failures:** Hard unexpected runtime/barrier failures call `failCaseRun`, halt all active sibling agents cleanly on the current `runId`, and freeze elapsed timers so the operator can inspect and **Re-run audit**.
- **Rate-limit pause checkpoints & auto-resume:** When an LLM provider hits a rate limit (`429`), transient overload (`503`/timeout), or auth/model config error (`401`/`404`), `pauseCaseRun` preserves the Phase 0 `delegatedRoles` plan (`__plan__`) and every finished specialist slot in encrypted `case_checkpoints` with a `CHK-...` checkpoint ID under `status = 'paused_rate_limit'`. The UI shows an amber pause banner (never red `RUN FAILED`), a single global readiness pulse (`probeReadiness()`, `30s`–`5m` backoff) checks when rate limits clear and resumes **only remaining unfinished work**, and changing providers/models in Settings or clicking **Resume now** wakes the case immediately.
