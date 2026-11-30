# Question 05: Production Trade-Offs — SQLite vs. PostgreSQL & Single-Process Workers

**Primary Source:** [`docs/production/01-current-state.md`](../production/01-current-state.md) & [`docs/production/03-implementation-status.md`](../production/03-implementation-status.md)  
**Typical Interview Question:** *"Why did you choose SQLite (`node:sqlite`) and an in-process orchestrator instead of PostgreSQL and Kafka/BullMQ? What breaks first if 500 companies sign up tomorrow, and how would you migrate it?"*

---

## 1. The Short Direct Answer (Say This First)

> *"SQLite WAL + an in-process Mozaik runtime gave us zero-dependency local/single-VPS durability with real transactions, atomic leases, encrypted vaults, and sub-millisecond reads for fast iteration and single-tenant pilots. We deliberately kept every production boundary honest in `docs/production/01-current-state.md` — and because storage (`CorridorDatabase`), queuing (`runWithDurableCaseRetries`), and SSE are cleanly isolated behind module interfaces, upgrading to PostgreSQL + external object storage + separate worker processes requires swapping adapters rather than rewriting domain math or agents."*

---

## 2. Exact Trade-Off Matrix (Current Architecture vs. Multi-Tenant Scale)

| Component | Why Built This Way Today | What Breaks Under Scale / Multi-Host | Production Upgrade Path |
| :--- | :--- | :--- | :--- |
| **Database (`node:sqlite` WAL)** | Zero setup, built into Node 22.5+, fast synchronous writes inside transactions (`BEGIN IMMEDIATE`), great for single-VPS & CLI runs (`corridor-audit <file>`). | Single-writer lock ceiling across heavy concurrent bursts; local file tied to one host (cannot scale Next.js horizontally across 2+ containers). | Migrate `CorridorDatabase` queries to **PostgreSQL** with connection pooling and row-level/workspace-scoped tenant isolation on every query. |
| **Queue & Mozaik Runtime (`orchestrator.ts`)** | `batchChain` + `CorridorState` keep 4+1 agents, SSE, breakpoints, and checkpoints coordinated in one process without Redis/BullMQ ops overhead. | Long Next.js deployments share CPU/memory with webhook ingestion & UI; restarting the web container restarts active streams; cannot scale worker concurrency horizontally. | Extract `CorridorOrchestrator` + `runRateLimitPulseWorker` into a **dedicated worker fleet** reading from **Postgres `FOR UPDATE SKIP LOCKED` / SQS / Redis** + transactional outbox + Redis Pub/Sub for SSE fan-out. |
| **Vault Keys & Raw Files (`vault.ts`, `raw_ingestions`)** | Self-contained AES-256-GCM encryption via `CORRIDOR_VAULT_KEY` + WAL backup (`VACUUM INTO` + `PRAGMA integrity_check`). | Raw PDFs/files bloat SQLite size; static hex env key lacks automated rotation; backups live on the same disk unless copied off-site. | Move raw payloads to **S3 with Object Lock (WORM)** + SSE-KMS, keep hashes/metadata in Postgres, and integrate **AWS KMS / Secrets Manager** envelope encryption + key rotation. |
| **Workspaces & Identity (`ws-default`)** | Loopback/demo auth works out of the box while still implementing Cognito OIDC + PKCE, session revocation (`auth_sessions`), and 4-tier RBAC. | Provisioning still anchors to `ws-default`; no self-serve workspace switcher UI; non-default workspaces fail closed (`503`) on unmigrated routes; invitations don't send emails yet. | Complete tenant-scoping migration across all 33 API routes, wire transactional email (SES/Postmark) for team invites, and add workspace creation/switching UI. |
| **Malware Scan & Telemetry** | Integrates ClamAV `INSTREAM` (`CORRIDOR_CLAMD_HOST`) failing closed in production (`NODE_ENV=production`) while allowing local dev without `clamd`. | Local dev records `not_configured`; no external metrics sink (Prometheus/OpenTelemetry) or PagerDuty alerts on dead-letters / sync failures. | Provision private VPC `clamd` sidecar, structured OpenTelemetry traces/metrics, dead-letter alerts, and `/api/health` readiness probes checking DB + KMS. |
| **Financial & Legal Scope** | Deterministic integer math + `SourceRef[]` + ECB benchmark rates surface evidence-backed discrepancies and draft disputes clearly marked synthetic/advisory. | `SourceRef` structural checks prove an excerpt came from the uploaded file — not that the bank PDF wasn't forged; connectors need live partner conformance tests. | Keep human `SettlementGateInterceptionHandler` mandatory for regulated actions, add bank-feed cryptographic attestation where supported, and run partner sandbox conformance suites. |

---

## 3. Why Highlighting Limits *Wins* Senior Interviews

Many candidates hurt themselves by claiming a hackathon/prototype codebase is *"100% web-scale production ready."* Senior interviewers spot the single-node SQLite database or in-process timers immediately.

When you proactively explain:
1. **Why** SQLite WAL + `begin immediate` leases + `case_checkpoints` were the right engineering trade-off for a single-host workbench and CLI package,
2. **Where** the exact failure boundary is (multi-instance writes, raw blob storage in DB, local key rotation, unmigrated workspace routes), and
3. **How** you structured the seams (`CorridorDatabase`, `DynamicEndpointRouter`, `runWithDurableCaseRetries`, `DataTrustReport`) to migrate cleanly without rewriting domain logic,

— you demonstrate **systems judgment**, which is the exact trait interviewers look for at mid-to-senior levels.
