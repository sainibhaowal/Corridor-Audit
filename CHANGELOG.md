# Changelog

CorridorAudit release history. Versions follow the policy in [docs/VERSIONING.md](docs/VERSIONING.md). Each release entry records the application scope and verified behavior at that release; it is not limited to files changed in the release commit.

## [Unreleased]

No unreleased changes.

## [0.5.0] - 2026-11-30

Feature and reliability release covering evidence-aware audits, resumable agent runs, clearer verdicts and analytics, provider reliability, and reconciled demonstration data. This release contains the changes recorded as Unreleased since `v0.4.0` and the subsequent fixes, documentation, and fixture updates through commit `bbf10ee`.

### Added

- **Structured `DataTrustReport` on verdicts and exports:** Added `dataTrust` (`level`: `VERIFIED_OBSERVED` | `PARTIAL_WITH_ASSUMPTIONS` | `UNVERIFIED_ESTIMATE`, `missingFields`, `assumptions`, `warnings`, `evaluatedChecks`, `skippedChecks`) across `AuditVerdict`, the Live Run Console, Case Inspector modal, and TXT/CSV/PDF/JSON reports (`src/core/types.ts`, `src/runtime/tools/audit-tools.ts`, `src/core/reports/export-formats.ts`).
- **Tolerant partial JSON ingestion:** `case-schema.ts` and `normalize-upload.ts` normalize nullable optional fields, `"evidence_gap"` source refs, empty optional strings, and omitted non-monetary invoice/wire metadata into `settlementEvidence: "incomplete"` with explicit `missingFields` and `assumptions`, rather than rejecting partial payloads with HTTP `400`.
- **Partial-delegation and specialist fallbacks:** `computeCaseAuditNumbers`, `finalize_settlement_action`, `trajectory-observer.ts`, and specialist tools (`terms-tools.ts`, `fx-tools.ts`, `wire-tools.ts`, `anomaly-tools.ts`) compute deterministic math on partial specialist sets, avoid silent unverified claims (including claims that require account history or fee-bearer clauses), and finalize incomplete cases as `EVIDENCE_INCOMPLETE`.
- **Rate-limit pause checkpointing and auto-resume:** Added `classifyProviderError`, `ProviderPauseError`, `probeReadiness()` pulse check, encrypted `__plan__` and `__pause_meta__` checkpoints (`CHK-...`), SQLite status `paused_rate_limit`, resume from partial checkpoints while skipping Phase 0 and completed specialists, background `startRateLimitPulseWorker` with `30s`–`5m` backoff, Settings/manual resume hooks, and the amber `PauseCheckpointPanel` banner.
- **Structured verdict briefs and same-currency parity:** Updated `finalize_settlement_action` (`audit-tools.ts`), `live-run-model.ts`, and `export-formats.ts` to format each verdict into `Finding`, `Key Audit Breakdown`, and `Evidence & Data Trust` Markdown sections, strip raw Markdown cleanly in TXT/CSV/PDF exports, and treat same-currency parity as exact rather than flagging skipped `fx` as an assumption.
- **Structured UI verdict breakdown cards:** Added `deriveVerdictBrief` (`src/components/live-run-model.ts`) so `VerdictPanel` (`live-run-console.tsx`) and `CaseInspectorModal` render verdict headers, aligned `label | detail` breakdown rows, and verification notes, including for legacy unformatted verdicts.
- **Live and completed Markdown rendering across cards and traces:** Added `normalizeStreamingMarkdown` and `variant="compact"` (`compactComponents`) in `src/components/markdown-content.tsx`, replaced negative-slice truncation (`tail`) with word-boundary `cleanMarkdownPreview` (`live-run-model.ts`), and wired `<MarkdownContent />` into `LeadAgentCard`, `SpecialistCard`, and `ToolRow` (`live-run-console.tsx`) and `AgentTraceTree` (`agent-trace-tree.tsx`). Streaming and finished output no longer expose raw `**` markers or previews cut mid-word.
- **Interactive fintech analytics suite and pointer-following tooltips:** Expanded `CorridorAnalyticsPanel` (`corridor-analytics-panel.tsx`, backed by `corridor-analytics-model.ts`) and `TraceWaterfall` (`trace-waterfall.tsx`) with theme-aware `--console-*` charts; smooth spline, area, and bar modes; Y-axis ticks; X-axis case/corridor labels; `AVG` benchmark line; Peak/Avg/Latest summary strip; Leak bps, FX bps, Fees, and Volume metrics; center-readout donut and stacked attribution bars; Case Risk Heat-Matrix tiles; Trust Progress meters; and cursor-following, edge-aware tooltips across charts and Gantt spans.
- **End-to-end data-trust and failure-halt tests:** Added `tests/data-trust-e2e.test.ts` and `tests/rate-limit-checkpoint-e2e.test.ts`, plus sibling-halt and frozen-timer tests in `tests/trajectory-persistence.test.ts`.
- **System design study material:** Added question-by-question architecture and implementation notes, then organized the material under `docs/system-questions` with a dedicated index.

### Changed

- **Provider API and retry behavior:** The OpenAI integration now uses the Responses API, requests high reasoning effort when supported, falls back when a provider rejects that setting, and applies `LLM_REQUEST_TIMEOUT_MS` (default `90000` ms), stream-idle timeouts, four-attempt retries, and shared OpenAI cooldown handling for rate limits.
- **Runtime recovery and run visibility:** Startup `requeueInterruptedCases()` requeues interrupted work; `failCaseRun` halts sibling agents; reruns isolate the latest run trajectory; run and agent timers freeze on completion or failure (`live-run-model.ts`, `corridor-workspace.tsx`, `agent-trace-tree.tsx`); and stalled agent loops and rate-limit interruption paths are handled explicitly.
- **Audit calculations and trust claims:** Deterministic calculations and finalization now tolerate partial specialist results, record checks that were skipped, and avoid unsupported claims when account history or fee-bearer terms are absent. Same-currency parity is treated as exact rather than as an unverified FX assumption.
- **Security and reverse-proxy behavior:** Origin checks account for the configured reverse-proxy context, and public logo assets remain accessible through middleware.
- **Synthetic demonstration fixtures:** Reconciled the one-at-a-time cases, provider-source exports, and real-world-format examples for consistent amounts, signs, currencies, references, fees, and balances. Documented that these records are synthetic; the three intentionally incomplete fixtures remain incomplete by design. Fixture consistency was checked locally; no VPS upload or live-app result is claimed.
- **Documentation:** Updated technical and API documentation for data-trust reporting, verdicts, schema, runtime recovery, and chart behavior. Added interview-preparation deep dives and moved architecture Q&A material into `docs/system-questions`.
- **Release presentation:** Updated the landing page version labels to match the `0.5.0` package release.

### Fixed

- Prevented audit loops and corrected rerun behavior around OpenAI rate limits.
- Fixed false same-currency FX trust assumptions and improved handling of incomplete evidence.
- Removed a duplicate Activity icon in the collapsed workspace sidebar.
- Corrected inconsistent synthetic payment examples and reconciliation totals across the dataset.

### Verification

- `npm run typecheck` passed.
- `npm run build` passed for application version `0.5.0`.
- `npm run build:web` passed with landing-page version labels set to `0.5.0`.
- Automated test results recorded during the pre-release work: 119 tests passed.

## [0.4.0] - 2026-11-29

Experience release focused on smoother navigation, theme handling, workspace recovery feedback, and landing page motion.

### Added

- **Theme persistence and transition:** Apply the saved theme before the page renders and provide a wave transition when switching themes.
- **Workspace recovery feedback:** Add a logo-led recovery indicator and route transitions for app navigation.
- **Public demo sign-in mode:** Allow shared demo sign-in while disabling account creation.

### Changed

- **Landing page motion:** Improve scroll reveal behavior and animate graph lines and fills without scaling the charts.
- **Workspace layout:** Refine responsive layout, navigation, terminal interactions, and loading feedback.
- **Runtime defaults:** Use port 1254 for the app and document the updated local URLs.

## [0.3.0] - 2026-11-28

Major feature release: 4+1 agent fleet, mission-control LiveRunConsole, NPM package with CLI binary, complete dataset rebuild, and comprehensive documentation.

### Added

- **4th Specialist Agent (`DuplicateAnomalyAgent`):** Added conditional fourth specialist for duplicate-wire detection and supplied beneficiary account-change checks. The agent fleet is now **4+1** (Terms, FX, Wire, Anomaly specialists + Auditor lead). All four run concurrently per case via `CorridorState` role-specific slots.
- **LiveRunConsole Mission-Control UI:** Replaced raw `AgentConversation` dump with polished `LiveRunConsole` — Case Rail, Command Deck (KPIs: Invoiced/Settled/FX Spread/Exposure), Phase Rail (5 stages: INGEST→PLAN→SPECIALISTS→CROSS-CHECK→VERDICT), Agent Fleet (lead + 4 specialists with live status/progress/narration), Human Gate (amber panel with proof line, recoverable amount, Approve/Reject+Steer/Stop), Verdict Panel (plain-English summary + money grid + dispute notice), Stream Panel (filterable timeline, expandable tool Input/Output tabs, copy-to-clipboard).
- **Complete Dataset Rebuild (8 Cases + 11 Provider Formats):**
  - 8 paired JSON cases: `case-2026-001` (Wise EUR SHA), `002` (SWIFT MT103 OUR violation), `003` (duplicate MT103), `004` (Wise USD→EUR FX spread), `005` (QuickBooks evidence incomplete), `006` (PayPal Express), `007` (Upwork fixed-price + 10% fee), `008` (Stripe payout with reconciliation).
  - 11 raw provider source files: Wise CSV (13-col balance stmt), Stripe payouts + reconciliation (gross/fee/net), Invoice register (VAT, line items), Bank CSV (receiver_fee, charge_bearer), SWIFT MT103 (FIN blocks {1:}{2:}{4:}{5:}, comma decimals, :71G for OUR violation), CAMT.053 v8 (namespace pinned, OPBD/CLBD, CRDT/DBIT, EndToEndId), PayPal Activity Download (29 cols), Upwork CSV (earnings + fees separate rows), Payoneer CSV.
  - Real-world format references: Wise columns, MT103 tags, CAMT.053 schema.
- **NPM Package with CLI Binary:** Added `bin` entry (`corridor-audit` / `ca`), esbuild CLI bundle (`dist/cli.js`), `files` array, `engines: node>=22.5`, `prepack` script. Installs globally: `npm i -g corridor-audit` → `corridor-audit <file>` runs full audit.
- **Standalone Design Preview:** `/design/live-run` route with 3 demo scenarios (live run, human gate, finalized verdict).
- **Troubleshooting & Quick Demo in README:** 30-second curl demo, 6-row troubleshooting table, provider format coverage matrix (CSV/MT103/CAMT.053/JSON/PDF/Images per provider).

### Changed

- **README.md:** Fixed "3 specialists" → "4 specialists"; added provider format matrix, quick demo curl, troubleshooting table, env docs link.
- **Case Study README:** Fixed "3 specialists" → "4 specialists"; fixed "raw content not encrypted" → "encrypted at rest with AES-256-GCM".
- **Production docs (01-current-state.md):** Fixed "three specialist agents" → "four specialist agents".
- **Dataset README:** Updated to 8 cases, 11 provider files, quick verification checklist for Live Agent Stream.
- **Architecture doc:** Tool count verified at 22 (5+4+4+3+6).

### Fixed

- **Terminal test flake:** `tests/terminal.test.ts` now passes (106/106 tests pass).
- **CLI bundle:** Externalized `dotenv` in esbuild to fix dynamic `require("fs")` error.
- **NPM package:** Removed runtime `data/*.db*` from `files` array; package size 594 kB (down from 1.8 MB).
- **Agent fleet docs:** All references to "3 specialists" updated to "4 specialists" across README, Case Study, Production docs.

### Verification

- **All 106 tests pass** (including previously flaky terminal test).
- **TypeScript typecheck passes.**
- **Production build passes** (Next.js + esbuild CLI).
- **CLI binary works:** `corridor-audit dataset/upload-one-at-a-time/case-2026-001-wise-sha-fee.json` → CLEAN verdict with full trace.
- **NPM pack dry-run:** 594 kB tarball, 73 files, no runtime DB files.
- **LiveRunConsole verified** at `/design/live-run` with 3 demo scenarios.

## [0.2.0] - 2026-11-27

Feature release for local persistence, ingestion records, integration setup, and the expanded review workbench. This remains a local preview; connector coverage and production safeguards are limited as described in the README and architecture documents.

### Added

- Added local SQLite persistence for cases, verdicts, integrations, sync runs, and raw-ingestion records across the implemented input paths.
- Added a data-source catalog, integration setup and OAuth flows, provider model discovery, configurable LLM settings, and an in-process integration sync worker. Stripe, Wise, QuickBooks Online, and Xero have provider-specific polling/mapping code; catalog entries do not imply complete provider-certified connectors.
- Added signed-webhook verification options for supported providers and AES-256-GCM encryption for integration credentials and webhook secrets.
- Added raw-ingestion inspection, download, and reprocessing views, plus an allowlisted in-app runtime console.
- Added the responsive three-panel workbench, case inspection, light/dark themes with reduced-motion-aware transitions, and compact panel controls.

### Changed

- Removed bundled synthetic demo scenarios and demo execution controls. Running an agent workflow now requires a configured LLM provider; the CLI requires an input file.
- Updated generated dispute text to request a review based on supplied records without asserting that a charge is unlawful or recoverable.
- Clarified that citation checks validate SourceRef structure and do not authenticate source documents or figures.
- Rewrote the README, architecture notes, case study, and diagrams to distinguish implemented behavior from incomplete connector coverage and deployment requirements.

### Known limitations

- This release is for local evaluation with synthetic or public data. It has no user authentication, authorization, tenant isolation, distributed durable queue, encrypted raw-payload storage, or production backup/monitoring controls.
- Integration coverage, OAuth lifecycle, provider mappings, webhook enforcement, and operational error handling require provider-specific setup and validation.
- Financial figures depend on submitted data and implemented approximations; they are not legal determinations or guarantees of recovery.

### Verification

- `npm test` passed: 16 tests.
- `npm run typecheck` passed.
- `npm run build` passed for application version `0.2.0`.
- `npm start -- --no-open` started the built app; `/` and `/api/health` returned HTTP 200, with health reporting app version `0.2.0` and Mozaik core `6.0.0`.

## [0.1.1] - 2026-11-26

Patch release for the command-line audit completion message and release documentation. Reconciliation rules and audit-rules version remain unchanged from `0.1.0`.

### Changed

- Replaced the CLI completion message that described every completed case as clean. The CLI now reports that case audits finished and directs operators to review the individual verdicts, preserving the distinction between execution completion and a clean audit result.
- Expanded release documentation to describe the application workflow, supported inputs, agent execution model, human review gate, verification results, and preview limitations.

### Verification

- `npm test` passed: 10 tests, including the App Router approval, reject-and-steer, and report flow.
- `npm run typecheck` passed.
- `npm run cli` completed all six bundled synthetic cases using the deterministic demo provider; the completion output no longer implies that all cases were clean.
- `npm run build` passed for the `0.1.1` application version.
- `npm start -- --no-open` started the production build; `/api/health` reported application version `0.1.1`, source revision `f041affec12c`, a clean working tree, demo provider mode, and audit-rules version `0.1.0`.

## [0.1.0] - 2026-11-26

Initial versioned preview release of CorridorAudit, a local demonstration application for reconciling cross-border payout records and investigating potential FX, fee, duplicate, and short-payment issues. The application is intended for the JigJoy Agents in Finance hackathon and uses synthetic or public data.

### Application and workflow

- Implemented a Next.js 15 App Router application in TypeScript with React, Tailwind CSS, and reusable shadcn-style UI primitives.
- Added a three-panel workspace for agent activity, case results and artifacts, corridor summaries, and ledger details.
- Added ingestion workflows for invoice and payout CSV, SWIFT MT103 text, ISO 20022 camt.053 XML, JSON, PDF text extraction, pasted text, inbound webhooks, and a local `data/inbox` watcher.
- Added six bundled synthetic scenarios: clean settlement, OUR fee deduction, unexplained short payment, orphaned wire, duplicate wire, and platform FX markup.

### Reconciliation and review

- Added Mozaik agent roles for contract and invoice terms, FX benchmarking, wire and fee analysis, conditional duplicate and account-change analysis, and final audit review.
- Runs specialist agents concurrently within an individual case; cases in a submitted batch are processed sequentially.
- Added deterministic TypeScript calculations using integer minor currency units for line items, withholding, FX spread, fees, and settlement variance. FX lookup uses the Frankfurter ECB reference-rate service with bundled fallback rates.
- Added a human review breakpoint for risk-bearing cases with approve, reject-and-steer, and stop decisions.
- Added downloadable JSON and text audit outputs, case history, source references, and a financial-use disclaimer. Fee findings can produce a dispute-letter draft; the application does not send letters or initiate payments.
- Added a deterministic demo provider for agent workflow execution without an LLM API key and configurable external LLM provider settings.

### Release and runtime support

- Established the initial preview release as `0.1.0`, added the annotated `v0.1.0` Git tag, and documented release versioning.
- Added application version, source revision, working-tree state, and audit-rules version to the UI, health response, and finalized audit verdicts.
- Updated the production launcher to invoke Next.js through Node, supporting project paths containing spaces.

### Known limitations

- The release is a local demonstration, not a production financial operations system. Cases, queue state, approvals, and reports are held in server memory and are lost on restart. Durable persistence, user authentication, and multi-tenant isolation are not implemented.
- Batch processing is sequential across cases; only specialist agents within one case run concurrently.
- Input handling is format-oriented and does not replace validation against a financial institution's complete production schema. Some payout-only inputs derive an invoice-like comparison record from payout data; source contracts and invoices require independent review.
- Citation checks validate reference presence and basic structure. They do not authenticate source documents or independently prove that every reported field matches its source.
- FX rates require network access when a requested rate is absent from bundled fallback data. Provider-backed LLM execution requires valid provider configuration.
- Use is limited to synthetic or public data. Real bank accounts, live funds movement, and financial decision-making are outside the supported scope.

### Verification recorded for 0.1.0

- `npm run typecheck` passed.
- `npm run build` passed.
- `npm test` passed: 10 tests, including the App Router approval, reject-and-steer, and report flow.
- `npm run cli` completed all six bundled cases using the deterministic demo provider.
- `npm start -- --no-open` started the production build from the project path; `/api/health` reported application version `0.1.0`, source revision `9c2d8e84111e`, a clean working tree, and audit-rules version `0.1.0`.
