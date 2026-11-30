# Question 04: Encrypted Vault Columns, Idempotency Leases & Hash-Chained Audit Logs

**Primary Sources:** [`src/core/db/schema.ts`](../../src/core/db/schema.ts) & [`src/core/db/database.ts`](../../src/core/db/database.ts)  
**Typical Interview Question:** *"How do you protect sensitive financial records in SQLite, prevent duplicate webhook deliveries from creating duplicate audits, and detect database tampering?"*

---

## 1. The Short Direct Answer (Say This First)

1. **AES-256-GCM Encryption at Rest:** Sensitive financial payloads (`raw_ingestions`, `cases`, `audit_verdicts`, `review_approvals`, `case_trajectory_events`, `case_checkpoints`, OAuth PKCE verifiers, and provider credentials) are encrypted through `src/core/security/vault.ts` before hitting SQLite, failing closed in production if `CORRIDOR_VAULT_KEY` isn't a valid 32-byte (64-hex-char) key.
2. **Idempotency + Leased Webhook Processing (`webhook_receipts`):** Composite primary key `(workspace_id, provider, event_id)` deduplicates webhook retries in `BEGIN IMMEDIATE` transactions, returns `409` on payload SHA-256 mismatch, and uses `processing_lease_expires_at` so crashed deliveries can recover safely.
3. **Tamper-Evident Audit Chain (`workspace_audit_log`):** Every state-changing event links `previous_hash` → `SHA-256(event + metadata)` (`event_hash`) inside the same SQLite transaction/savepoint as the mutation it records, verifiable end-to-end via `verifyWorkspaceAuditChain()`.

---

## 2. Encrypted Vault Columns & Fail-Closed Design

SQLite runs with `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`. Across its **22 tables**, encryption flags (`*_encrypted INTEGER NOT NULL DEFAULT 0/1`) allow backward-compatible schema migration while encrypting:

| Table | Encrypted Column(s) | Purpose |
| :--- | :--- | :--- |
| `workspaces` | `webhook_signing_secret_enc` | Per-workspace HMAC signing secret |
| `integrations` | `credentials_enc` | OAuth access/refresh tokens & API credentials |
| `llm_provider_settings` | `api_key_enc` | Stored LLM provider API key |
| `oauth_authorization_states` | `code_verifier_enc` | Single-use PKCE `code_verifier` |
| `raw_ingestions` | `raw_content`, `filename`, `metadata_json`, `parse_error` (`*_encrypted`) | Original uploaded CSV/MT103/CAMT/PDF/email payloads |
| `cases` | `payload_json` (`payload_json_encrypted`) | Normalized `SettlementCase` JSON |
| `audit_verdicts` | `verdict_json` (`verdict_json_encrypted`) | Final verdict numbers, summary, citations, dispute draft |
| `review_approvals` | `pending_json` (`pending_json_encrypted`) | Breakpoint payload + `args_sha256` + `case_evidence_sha256` |
| `case_trajectory_events` | `event_json` (`event_json_encrypted`) | Live/replayed Mozaik execution trace |
| `case_checkpoints` | `checkpoint_json` (`checkpoint_json_encrypted`) | Completed specialists, `__plan__`, and `__pause_meta__` |

**Why keep certain metadata columns plaintext alongside encrypted blobs?**
- Indexed operational fields (`case_id`, `workspace_id`, `status`, `sha256`, `occurred_at`, `lease_expires_at`, `sequence`) remain plaintext SQLite columns so queue claiming, deduplication, and SSE cursor queries (`WHERE workspace_id = ? AND sequence > ?`) run fast SQL indexes without decrypting every row in the database!
- Secret decryption failures fail closed instead of silently regenerating credentials.

---

## 3. Webhook Idempotency & Payload Conflict Detection (`webhook_receipts`)

Look at `CorridorDatabase.recordWebhookReceipt` (`src/core/db/database.ts`):
1. Computes `sha256 = SHA-256(rawContent)`.
2. Opens `BEGIN IMMEDIATE` (acquiring SQLite's write lock up front so concurrent duplicate webhook HTTP hits serialize cleanly instead of hitting `SQLITE_BUSY` mid-transaction).
3. Checks `PRIMARY KEY (workspace_id, provider, event_id)`:
   - **Already exists:** Loads existing `raw_ingestions` record and returns `{ duplicate: true, conflict: existing.payload_sha256 !== sha256, status, ingestion }`.
     - Same `event_id` + same `sha256` → idempotent `200 OK` (or `503 Retry-After: 5` if an active `processing_lease_expires_at` hasn't finished committing cases yet).
     - Same `event_id` + **different** `sha256` → `409 Conflict` (prevents spoofing/mutating an already-seen event ID!).
   - **New event:** Inserts `raw_ingestions` + `webhook_receipts` (`status = 'received'`) together and `COMMIT`s.
4. Once normalized cases commit to `cases`, `markWebhookReceiptStatus` updates `webhook_receipts.status = 'queued'` in the **same transaction** — ensuring you never acknowledge `202 Accepted` without durable case storage.

---

## 4. Tamper-Evident Hash-Chained Audit Log (`workspace_audit_log`)

Look at `appendWorkspaceAuditEvent` & `verifyWorkspaceAuditChain` (`src/core/db/database.ts`):
1. **Atomic Savepoint Coupling:** If called inside an outer transaction (`this.db.isTransaction`), uses `SAVEPOINT audit_event_append` ... `RELEASE SAVEPOINT` (rolling back to savepoint on failure); otherwise wraps in `BEGIN IMMEDIATE` / `COMMIT`. That guarantees a case claim, approval decision, or setting mutation and its audit record **commit or roll back together**.
2. **Strict Monotonic Sequence & Chaining:**
   - Fetches the latest `(sequence, event_hash)` for `workspace_id` (`ORDER BY sequence DESC LIMIT 1`).
   - Next `sequence = (previous?.sequence || 0) + 1`, `previousHash = previous?.event_hash || "GENESIS"`.
   - Computes `eventHash = SHA-256(JSON.stringify(event))`.
3. **Full-Chain Verification (`verifyWorkspaceAuditChain`):**
   - Reads rows in `sequence ASC` order.
   - Recomputes `SHA-256` over every field + verifies `sequence === index + 1` and `event.previousHash === previousHash`.
   - Any direct SQLite `UPDATE` on a row's action/actor/metadata, or `DELETE` of an interior row, immediately fails `valid: false`!

---

## 5. Honest Security Limits to Know Cold (Senior Interview Gold)

Never oversell a hash chain on a local SQLite file:
- **What it detects:** Casual/accidental out-of-band SQLite row edits or interior deletions.
- **What it does NOT protect against:** A privileged attacker with filesystem root access deleting trailing rows *or* recomputing all subsequent `event_hash` values from scratch (because there is no external WORM anchor or HSM-signed Merkle root yet). Saying *"It is tamper-evident operational history, not immutable WORM compliance storage — for production we would ship periodic Merkle roots / logs to an append-only S3 Object Lock bucket or CloudTrail/KMS anchor"* immediately signals senior security maturity!
