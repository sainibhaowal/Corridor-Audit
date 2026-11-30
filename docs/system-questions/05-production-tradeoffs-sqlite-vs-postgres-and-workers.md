# System Question 05: Architecture Trade-Offs — SQLite vs. PostgreSQL & Single-Process Workers

**Primary Sources:** [`docs/production/01-current-state.md`](../production/01-current-state.md) & [`docs/production/03-implementation-status.md`](../production/03-implementation-status.md)  
**Question:** *"Why does CorridorAudit currently use SQLite (`node:sqlite`) and an in-process orchestrator instead of PostgreSQL and distributed queues, what breaks under multi-tenant scale, and what is the exact migration path?"*

---

## 1. Direct System Answer

SQLite WAL + an in-process Mozaik runtime provide zero-dependency local, CLI, and single-VPS durability with ACID transactions, atomic leases, encrypted vaults, and low-latency reads. Every persistence, queuing, and routing concern sits behind clean module seams (`CorridorDatabase`, `runWithDurableCaseRetries`, `DynamicEndpointRouter`), while [`docs/production/01-current-state.md`](../production/01-current-state.md) explicitly documents the exact boundaries before multi-tenant horizontal scale.

---

## 2. Architecture Trade-Off Matrix (Current Preview vs. Multi-Tenant Production)

| Component | Why Built This Way Today | Scaling / Multi-Host Boundary | Target Production Upgrade |
| :--- | :--- | :--- | :--- |
| **Database (`node:sqlite` WAL)** | Zero external infra, built into Node 22.5+, fast synchronous ACID transactions (`BEGIN IMMEDIATE`), ideal for single-VPS & CLI runs (`corridor-audit <file>`). | Single-writer lock contention under heavy concurrent bursts; local DB file cannot be shared across horizontally scaled Next.js containers. | Migrate `CorridorDatabase` queries to **PostgreSQL** with connection pooling and workspace-scoped row isolation across all queries. |
| **Queue & Mozaik Runtime (`orchestrator.ts`)** | `batchChain` + `CorridorState` coordinate 4+1 agents, SSE, breakpoints, and checkpoints inside one process without Redis/BullMQ ops complexity. | Web API requests share CPU/memory with agent execution; container restarts interrupt live streams; no independent worker autoscaling. | Move `CorridorOrchestrator` + `runRateLimitPulseWorker` into a **separate worker service** backed by **Postgres `FOR UPDATE SKIP LOCKED` / SQS / Redis** + transactional outbox + Redis Pub/Sub SSE fan-out. |
| **Vault Keys & Raw Payloads (`vault.ts`, `raw_ingestions`)** | Self-contained AES-256-GCM encryption (`CORRIDOR_VAULT_KEY`) and WAL backups (`VACUUM INTO` + `PRAGMA integrity_check`). | Storing raw files inside SQLite grows DB size; static env hex keys lack automated rotation; backups remain local unless replicated off-host. | Store raw binary files in **S3 with Object Lock (WORM)** + SSE-KMS, keep hashes/metadata in Postgres, and integrate **AWS KMS / Secrets Manager** envelope key rotation. |
| **Workspaces & Identity (`ws-default`)** | Supports zero-config loopback/demo mode alongside Cognito OIDC + PKCE, persisted session revocation (`auth_sessions`), and 4-tier RBAC. | Sign-in defaults to `ws-default`; no self-serve workspace switcher UI; non-default workspace tokens fail closed (`503`) on unmigrated routes; invitations do not send email. | Finish workspace-scoping across all 33 API routes, add transactional invitation emails (SES/Postmark), and expose multi-workspace UI switching. |
| **Malware Scan & Observability** | Supports ClamAV `INSTREAM` (`CORRIDOR_CLAMD_HOST`) failing closed when `NODE_ENV=production` while permitting local dev without `clamd`. | Local mode logs `not_configured`; lacks external metrics/tracing sinks (OpenTelemetry) and automated alerts on dead letters or failed syncs. | Deploy private VPC `clamd` sidecar, emit OpenTelemetry spans/metrics, add dead-letter alerting, and expand `/api/health` readiness checks to verify Postgres + KMS. |
| **Financial & Legal Guarantees** | Deterministic integer math + `SourceRef[]` + ECB reference rates flag discrepancies transparently with explicit synthetic/advisory disclaimers. | `SourceRef` verifies structural origin in supplied files — not cryptographic authenticity of a bank PDF; connectors need live partner conformance runs. | Retain mandatory human review (`SettlementGateInterceptionHandler`) for high-risk actions, add direct bank-feed attestation where available, and run partner sandbox conformance suites. |

---

## 3. Why Clean Module Seams Matter

Because storage (`CorridorDatabase`), retry/lease logic (`runWithDurableCaseRetries`), LLM transport (`DynamicEndpointRouter`), and deterministic accounting (`src/core/money.ts`) are decoupled:
1. None of the financial formulas, SWIFT/ISO 20022 parsers, or Mozaik specialist tools depend directly on SQLite SQL syntax or Next.js HTTP handlers.
2. Migrating from single-host SQLite to distributed PostgreSQL + S3 + separate workers swaps infrastructure adapters while keeping `src/core/money.ts`, `DataTrustReport`, and agent workflows intact.
