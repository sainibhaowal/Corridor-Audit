# Codebase Module Map (`src/` & `tests/`)

## 1. Core Domain, Parsers & Reports (`src/core/`)
| Module | Responsibility |
| :--- | :--- |
| `src/core/money.ts` | Deterministic integer minor-unit arithmetic (`parseDecimalStringToMinor`, `convertMinorUnits`, `validateIbanMod97`, `validateBicFormat`, `computeTaxWithholding`). Zero LLM math. |
| `src/core/types.ts` | Canonical TypeScript interfaces: `SettlementCase`, `InvoiceInput`, `WireOrBankInput`, `AuditVerdict`, `SourceRef`, `PendingBreakpointDecision`, `TrajectoryEvent`. |
| `src/core/fx/frankfurter-client.ts` | Live ECB mid-market FX lookup (`api.frankfurter.app`) with automatic fallback to `data/fallback-rates.json`. |
| `src/core/parsers/mt103-parser.ts` | Multi-block SWIFT MT103 parser (`:20:`, `:32A:`, `:50K:`, `:59:`, `:70:`, `:71A:`, `:71F:`, `:71G:`) with grounded `SourceRef` extraction. |
| `src/core/parsers/camt053-parser.ts` | ISO 20022 `camt.053` / `pacs.008` XML parser extracting settlement amounts, charges, and repair fees. |
| `src/core/parsers/csv-parser.ts` | Upwork, Stripe, Wise, Payoneer, and bank/invoice CSV parsers. |
| `src/core/parsers/pdf-parser.ts` | Extracts text from text-based PDFs and rejects mislabeled or image-only non-extractable PDFs. |
| `src/core/parsers/ocr-extractor.ts` | Hybrid OCR for receipt images (`.png`, `.jpg`, `.jpeg`, `.webp`): uses configured Vision LLM when capable and automatically falls back to local `tesseract.js` OCR for text-only models or Vision failures. |
| `src/core/ingest/normalize-upload.ts` | Unified format auto-detection (`json`, `xml`, `mt103`, `csv`, `pdf`, `text`) and `markSuppliedWireEvidence` (`observed` vs `incomplete` vs `estimated`). |
| `src/core/ingest/case-schema.ts` & `limits.ts` | Zod validation and bounded case/wire limits for JSON, CSV, MT103, XML, and email attachment batches. |
| `src/core/reports/export-formats.ts` | Multi-format exporters: `buildVerdictTxt`, `buildVerdictsCsv` (with formula-injection protection), and `buildVerdictPdf` (zero-dependency PDF 1.4), including `DataTrustReport` and clean plain-text Markdown stripping. |
| `src/core/llm/providers.ts` | `DynamicEndpointRouter` supporting NVIDIA NIM, Gemini, Groq, OpenRouter, OpenAI, Anthropic, and Ollama with live `/models` discovery, `LLM_REQUEST_TIMEOUT_MS`, 4-attempt retries, OpenAI spacing cooldown, `classifyProviderError`, and `probeReadiness()`. |
| `src/core/integrations/` | `catalog.ts` (12-provider catalog), `connectors.ts` (Stripe, Wise Sandbox V2/Prod, QuickBooks, Xero, generic JSON), `oauth.ts` (PKCE S256 & Basic auth), `http.ts` (SSRF + DNS pinning + timeouts), `email-parser.ts`. |
| `src/core/policies/tax-profile.ts` | Resolves explicit invoice withholding rate vs. workspace tax profile. |

---

## 2. Mozaik Multi-Agent Runtime (`src/runtime/`)
| Module | Responsibility |
| :--- | :--- |
| `src/runtime/corridor-runtime.ts` | `defineRuntime<CorridorState>()` with isolated per-role state slots (`termsByCaseId`, `fxByCaseId`, `wireByCaseId`, `anomalyByCaseId`, `auditByCaseId`, `pendingApprovals`), `delegateSubagents`, `requestSpecialistRerun`, `pauseCaseRun`, `failCaseRun` (sibling halt), and checkpoint restoration in `registerCase`. |
| `src/runtime/orchestrator.ts` | `CorridorOrchestrator` singleton: initializes Mozaik runtime, joins the 4+1 agents + observer, restores `case_checkpoints` (`__plan__`, specialists, `__pause_meta__`), starts `./data/inbox/` hot-folder watcher, `startCaseQueueWorker`, `startRateLimitPulseWorker` (`30s`–`5m` backoff), `startBackgroundSyncWorker`, and serializes batches with `runWithDurableCaseRetries`. |
| `src/runtime/agents/corridor-agents.ts` | Defines `AuditorAgent` (`onCaseQueuedPlan` Lead-LLM planner + `onAllSpecialistsReady` verifier) and parallel specialist subagents (`TermsAgent`, `FxBenchmarkAgent`, `WireDetectiveAgent`, `DuplicateAnomalyAgent`) waking on `subagents.delegated` and `specialist.rerun`. |
| `src/runtime/agents/agent-prompts.ts` | System prompts enforcing tool-first execution, zero fabricated figures, and structured Markdown verdicts. |
| `src/runtime/agents/trajectory-observer.ts` & `trajectory-context.ts` | Streams Mozaik lifecycle & tool events to encrypted SQLite `case_trajectory_events` and SSE (`/api/events`), tracks active `runId`, synthesizes incomplete fallback slots when specialists omit outputs on sparse cases, and persists encrypted specialist checkpoints. |
| `src/runtime/interception/settlement-gate.ts` | `SettlementGateInterceptionHandler` pausing `finalize_settlement_action` for human review (`Approve`, `Reject & Steer`, `Stop`). |
| `src/runtime/interception/human-override.ts` | Validates human override provenance against recorded `review_approvals`. |
| `src/runtime/tools/*.ts` | Instrumented specialist & auditor tools (`terms-tools.ts`, `fx-tools.ts`, `wire-tools.ts`, `anomaly-tools.ts`, `audit-tools.ts`, `trust-helpers.ts`, `instrument.ts`). |
| `src/runtime/workers/*.ts` | `durable-case-queue.ts` (bounded retries + dead-letter queue + `paused_rate_limit` state), `sync-worker.ts` (scheduled incremental + periodic full sync), `review-approval-expiry.ts`. |

---

## 3. Frontend Workbench (`src/components/` & `src/app/`)
| Component | Responsibility |
| :--- | :--- |
| `src/components/corridor-workspace.tsx` | 3-panel workbench shell: navigation, sidebar drag-and-drop / click `Upload source` with live stage indicator (`uploading` → `processing` → `ingested`), top toast notification, auto-switch to Live Agent Stream, paused-checkpoint resume controls, `AgentTraceTree` / `LiveRunConsole` host, breakpoint resolution controls, and Cases / Artifacts / Ledger drawer. |
| `src/components/live-run-console.tsx` & `live-run-model.ts` | Mission-control Live Run Console (`CommandDeck`, `PhaseRail`, `LeadAgentCard`, `SpecialistCard`, `PauseCheckpointPanel`, `HumanGatePanel`, `VerdictPanel`, `StreamPanel`): derives latest-run cards, freezes timers on pause/completion/failure, parses verdicts into aligned structured breakdown cards (`deriveVerdictBrief`), and renders live activity/narration previews with `cleanMarkdownPreview`. |
| `src/components/markdown-content.tsx` | Safe `ReactMarkdown` + `remarkGfm` renderer with `default`, `terminal`, and `compact` card variants plus `normalizeStreamingMarkdown` to auto-balance unclosed inline `` ` ``, `**`, and `__` tokens during real-time SSE streaming. |
| `src/components/agent-trace-tree.tsx` | Collapsible nested execution trace tree: root summary toggle (`Working (Xs)...` → `Worked for Xs · N agents, M tools, K thoughts`), `Expand all` / `Collapse all`, live parallel Barrier row, nested `›` `Subagent` / `Lead Agent` branches with `Thinking`, expandable `ARGS`/`RESULT` tool-call payloads, and `<MarkdownContent />` branch outputs. |
| `src/components/corridor-summary-view.tsx` | KPI summary cards, interactive `CorridorAnalyticsPanel`, per-case verdict table, and batch **Export Sheet (.csv)** / **Export All (.json)**. |
| `src/components/corridor-analytics-panel.tsx` & `corridor-analytics-model.ts` | Interactive fintech analytics suite with pointer-following tooltips: full-width smooth Area/Line/Bar trend chart (`computeNiceScale`, `buildSmoothSvgPath`, Y/X axes, `AVG` benchmark, `Leak bps`/`FX bps`/`Fees`/`Volume`), Stacked/Donut Cost Attribution with dynamic center readout, Agent Telemetry, Case Risk Heat-Matrix tiles, and Trust Scorecard gauges. |
| `src/components/case-inspector-modal.tsx` | Case Inspector modal with **Structured Summary & Cent Ledger**, **Data Trust Banner**, **Trace Waterfall (Gantt)**, **In-Built File Preview** (inline `.pdf` iframe, parsed `.csv` table, `.txt`, `.json`), **Technical JSON**, and **Review Request Draft (.txt)**. |
| `src/components/trace-waterfall.tsx` | Millisecond-accurate parallel execution Gantt chart showing concurrent specialist lanes, deterministic tool durations, `AuditorAgent`, breakpoint pauses, and cursor-following span tooltips. |
| `src/components/inbound-sources-view.tsx` | File drag-and-drop & paste uploader (`.csv`, `.txt`, `.xml`, `.json`, `.pdf`). |
| `src/components/raw-vault-view.tsx` | Raw Data Vault browser with SHA-256 inspection, raw download, and reprocess triggers. |
| `src/components/integrations-panel.tsx` | OAuth2 / API token connector cards and manual sync controls. |
| `src/components/settings-view.tsx` & `provider-settings-modal.tsx` | Workspace tax/threshold/team settings + LLM provider key, `/models` discovery, and custom display label config (automatically waking `paused_rate_limit` cases on save). |
| `src/components/workbench-terminal.tsx` | Bottom terminal & Mozaik runtime console drawer. |

---

## 4. Verification Suite (`tests/`)
All **119 tests** run via `npm test` (`node --import tsx --test tests/*.test.ts`), covering auth/RBAC, money math, parsers (`mt103`, `camt053`, `csv`, `pdf`, hybrid Vision + `tesseract.js` OCR), vault encryption, OAuth PKCE, SSRF DNS pinning, provider sync cursors, ClamAV scanning, durable retries, persistent case sequences, encrypted agent & rate-limit pause checkpoints (`rate-limit-checkpoint-e2e.test.ts`), `DataTrustReport`, tolerant JSON, `deriveVerdictBrief`, `normalizeStreamingMarkdown`, and analytics scaling/spline math (`data-trust-e2e.test.ts`), SHA-256 upload deduplication, Lead-LLM `delegate_subagents` dynamic hiring, targeted single-specialist re-runs, sibling failure halt + frozen timers (`trajectory-persistence.test.ts`), audit log hash-chaining, and report exports (`.txt`, `.csv`, `.pdf`, `.json`).
