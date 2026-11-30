# CorridorAudit System Questions & Architecture Deep Dives

This folder documents the **five core system architecture questions** behind **CorridorAudit** — one dedicated `.md` file per question, grounded directly in the exact source files, constants, SQLite tables, and architectural trade-offs in this repository.

---

## System Question Index

| # | Document | Source Focus | System Design Topic |
| :--- | :--- | :--- | :--- |
| **01** | [**Why Integer Minor Units & Mod-97 Prevent Float Drift**](./01-integer-minor-units-and-mod97.md) | [`src/core/money.ts`](../../src/core/money.ts) | Separating deterministic integer accounting from LLM inference, zero/three-decimal currencies, & Cent-Conservation equation |
| **02** | [**How Queue Leases, Checkpoints & Rate-Limit Recovery Work**](./02-orchestrator-leases-checkpoints-and-pulse.md) | [`src/runtime/orchestrator.ts`](../../src/runtime/orchestrator.ts) & [`durable-case-queue.ts`](../../src/runtime/workers/durable-case-queue.ts) | Atomic SQLite claims, `60s`/`20s` leases, Phase 0 + specialist checkpoint resume, & `30s`–`300s` readiness pulse |
| **03** | [**How LLM Routing, Timeouts, Retries & Error Classification Work**](./03-llm-router-timeouts-retries-and-error-classification.md) | [`src/core/llm/providers.ts`](../../src/core/llm/providers.ts) | `AsyncSemaphore`, stream idle timeouts (`90s`), `reasoningEffort` fallback, OpenAI cooldowns, & `classifyProviderError` |
| **04** | [**Encrypted Vault Columns, Webhook Idempotency & Audit Hash Chain**](./04-database-vault-idempotency-and-audit-chain.md) | [`src/core/db/schema.ts`](../../src/core/db/schema.ts) & [`database.ts`](../../src/core/db/database.ts) | AES-256-GCM at rest, `webhook_receipts` conflict detection, & `workspace_audit_log` SHA-256 chaining |
| **05** | [**Architecture Trade-Offs: SQLite vs. PostgreSQL & Process-Local Workers**](./05-production-tradeoffs-sqlite-vs-postgres-and-workers.md) | [`docs/production/01-current-state.md`](../production/01-current-state.md) | Single-host SQLite & worker boundaries, failure points at multi-tenant scale, & modular upgrade path |

---

## High-Level System Summary

> CorridorAudit separates probabilistic AI planning from deterministic financial math. An orchestrated 4+1 `@mozaik-ai/core` agent fleet decides which checks to run and parses messy documents, while every currency calculation runs in TypeScript integer minor units (`src/core/money.ts`) against official ECB rates. Operational state lives in encrypted SQLite with `60s` leased case claims, resumable specialist checkpoints, `429` rate-limit pause recovery, idempotent webhooks, and a hash-chained audit trail — with clear boundaries documented where single-host SQLite ends and PostgreSQL/KMS/distributed workers begin for multi-tenant scale.
