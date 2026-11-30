# System Question 04: Encrypted Vault Columns, Webhook Idempotency & Hash-Chained Audit Logs

**Primary Sources:** [`src/core/db/schema.ts`](../../src/core/db/schema.ts) & [`src/core/db/database.ts`](../../src/core/db/database.ts)  
**Question:** *"How are sensitive financial records encrypted in SQLite, how do duplicate webhook deliveries avoid creating duplicate cases or silent mutations, and how does the tamper-evident audit log work?"*

---

## 1. Direct System Answer

1. **AES-256-GCM Encryption at Rest:** Financial payloads (`raw_ingestions`, `cases`, `audit_verdicts`, `review_approvals`, `case_trajectory_events`, `case_checkpoints`, OAuth PKCE verifiers, and provider credentials) are encrypted through `src/core/security/vault.ts` before persistence, failing closed in production unless `CORRIDOR_VAULT_KEY` is a valid 32-byte (64-hex-char) key.
2. **Idempotent Leased Webhooks (`webhook_receipts`):** Composite primary key `(workspace_id, provider, event_id)` deduplicates retries inside `BEGIN IMMEDIATE` transactions, flags SHA-256 payload mismatches as `409 Conflict`, and tracks `processing_lease_expires_at` for crash recovery.
3. **Tamper-Evident Audit Chain (`workspace_audit_log`):** Every state-changing action links `previous_hash` → `SHA-256(event + metadata)` (`event_hash`) inside the same SQLite transaction/savepoint as the mutation it records, verifiable end-to-end via `verifyWorkspaceAuditChain()`.

---

## 2. Encrypted Vault Columns & Indexed Operational Columns

SQLite runs with `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`. Across **22 tables**, explicit `*_encrypted INTEGER` flags allow seamless in-place migration while protecting:

| Table | Encrypted Column(s) | Purpose |
| :--- | :--- | :--- |
| `workspaces` | `webhook_signing_secret_enc` | Per-workspace HMAC signing secret |
| `integrations` | `credentials_enc` | OAuth access/refresh tokens & API credentials |
| `llm_provider_settings` | `api_key_enc` | Stored LLM provider API key |
| `oauth_authorization_states` | `code_verifier_enc` | Single-use PKCE `code_verifier` |
| `raw_ingestions` | `raw_content`, `filename`, `metadata_json`, `parse_error` (`*_encrypted`) | Original CSV/MT103/CAMT/PDF/email payloads |
| `cases` | `payload_json` (`payload_json_encrypted`) | Normalized `SettlementCase` JSON |
| `audit_verdicts` | `verdict_json` (`verdict_json_encrypted`) | Final verdict figures, summary, citations, dispute draft |
| `review_approvals` | `pending_json` (`pending_json_encrypted`) | Breakpoint payload + `args_sha256` + `case_evidence_sha256` |
| `case_trajectory_events` | `event_json` (`event_json_encrypted`) | Live and replayed Mozaik execution trace |
| `case_checkpoints` | `checkpoint_json` (`checkpoint_json_encrypted`) | Completed specialists, `__plan__`, and `__pause_meta__` |

**Why keep structural operational columns plaintext alongside encrypted blobs?**
- Indexed columns (`case_id`, `workspace_id`, `status`, `sha256`, `occurred_at`, `lease_expires_at`, `sequence`) remain unencrypted so queue claims, SHA-256 dedup checks, and SSE cursor queries (`WHERE workspace_id = ? AND sequence > ?`) use SQL indexes without decrypting every row on read.
- Decryption failures fail closed instead of silently rotating keys or masking errors.

---

## 3. Webhook Idempotency & Payload Conflict Detection (`webhook_receipts`)

In `CorridorDatabase.recordWebhookReceipt` (`src/core/db/database.ts`):
1. Computes `sha256 = SHA-256(rawContent)`.
2. Opens `BEGIN IMMEDIATE` (acquiring SQLite's write lock up front so concurrent deliveries serialize cleanly rather than colliding mid-transaction).
3. Queries `PRIMARY KEY (workspace_id, provider, event_id)`:
   - **Existing receipt:** Loads the linked `raw_ingestions` row and returns `{ duplicate: true, conflict: existing.payload_sha256 !== sha256, status, ingestion }`:
     - Same `event_id` + identical `sha256` → idempotent `200 OK` (or `503 Retry-After: 5` if an active `processing_lease_expires_at` is still committing cases).
     - Same `event_id` + **different** `sha256` → `409 Conflict` (blocks mutating/spoofing an already-recorded delivery ID).
   - **New event:** Inserts `raw_ingestions` + `webhook_receipts` (`status = 'received'`) atomically and commits.
4. Once normalized cases persist to `cases`, `markWebhookReceiptStatus` updates `webhook_receipts.status = 'queued'` inside the **same transaction** — guaranteeing `202 Accepted` is never returned before durable queueing commits.

---

## 4. Tamper-Evident Hash-Chained Audit Log (`workspace_audit_log`)

In `appendWorkspaceAuditEvent` & `verifyWorkspaceAuditChain` (`src/core/db/database.ts`):
1. **Atomic Savepoint Coupling:** When invoked inside an existing transaction (`this.db.isTransaction`), creates `SAVEPOINT audit_event_append` ... `RELEASE SAVEPOINT` (rolling back on error); otherwise wraps in `BEGIN IMMEDIATE` / `COMMIT`. Mutations (case claims, approvals, settings) and their audit logs always succeed or roll back together.
2. **Monotonic Sequence & SHA-256 Chaining:**
   - Reads the latest `(sequence, event_hash)` for `workspace_id` (`ORDER BY sequence DESC LIMIT 1`).
   - Assigns `sequence = (previous?.sequence || 0) + 1`, `previousHash = previous?.event_hash || "GENESIS"`.
   - Computes `eventHash = SHA-256(JSON.stringify(event))`.
3. **Full-Chain Verification (`verifyWorkspaceAuditChain`):**
   - Scans rows in `sequence ASC` order.
   - Recomputes `SHA-256` over each row and checks `sequence === index + 1` plus `event.previousHash === previousHash`.
   - Direct SQLite row edits or interior row deletions fail verification (`valid: false`).

---

## 5. Security Boundaries & Honest Scope

- **Detected:** Out-of-band SQLite `UPDATE`s or interior `DELETE`s in `workspace_audit_log`.
- **Not prevented alone:** A privileged host/root attacker deleting trailing events *or* recomputing all hashes across the file, because SQLite rows are not anchored to external WORM storage. Production compliance adds periodic Merkle roots / log shipping to immutable S3 Object Lock or KMS-signed external storage.
