# System Question 03: How LLM Routing, Timeouts, Retries & Error Classification Work

**Primary Source:** [`src/core/llm/providers.ts`](../../src/core/llm/providers.ts)  
**Question:** *"How does the system support 7 LLM providers behind one runtime, prevent hanging streams, space rate-limited requests, and distinguish retryable/pausable errors from configuration mistakes?"*

---

## 1. Direct System Answer

1. **`DynamicEndpointRouter` adapts 7 providers behind `@mozaik-ai/core`'s `Endpoint` contract**, enabling live provider/model switching from `.env` or the Settings UI without restarting agents.
2. **All inference traffic is bounded by concurrency (`AsyncSemaphore`) and dual timeouts** (`withPromiseTimeout` for unary requests, `iterateWithIdleTimeout` per streamed event, default `90_000ms`) so stalled upstream connections cannot hang a run indefinitely.
3. **Resilience works across three layers:**
   - Automatic downgrade if a model rejects `reasoningEffort: "high"`.
   - Up to `MAX_LLM_ATTEMPTS = 4` jittered backoff retries (`retryDelayMs`) + shared OpenAI spacing (`OPENAI_MIN_REQUEST_INTERVAL_MS = 6100ms`).
   - Structured classification (`classifyProviderError`) separating `"rate_limit"`, `"provider_config"`, and `"other"`, plus a single-flight `probeReadiness()` check.

---

## 2. Multi-Provider Routing & Runtime Hot-Swapping

`PROVIDER_DEFAULTS` maps 7 providers:
- `nvidia`, `groq`, `openrouter`, `ollama` → `OpenAIChatCompletions`
- `openai` → `OpenAIResponses`
- `gemini` → `GeminiGenerateContent`
- `anthropic` → `AnthropicMessages`

Configuration precedence (`resolveInitialProviderConfig` & `initCorridorOrchestrator`):
1. Explicit `LLM_PROVIDER` env var, or auto-detection in key priority order (`nvidia` → `openai` → `gemini` → `anthropic` → `groq` → `openrouter`).
2. Persisted workspace settings (`llm_provider_settings` SQLite table) override `.env` on boot.
3. `createSupportedModelsList()` exposes a single logical model slot (`ACTIVE_MODEL_SLOT = "corridor-active-model"`) backed by `router.run` and `router.stream`. Because agents reference the slot name rather than hardcoded model IDs, `router.updateConfig(...)` swaps providers/models immediately.

---

## 3. Concurrency Caps & Stream Idle Timeouts (Preventing Hung Runs)

- **`AsyncSemaphore` (`maxConcurrent = MAX_CONCURRENT_LLM_CALLS || 3`):** Since up to 4 specialists wake concurrently in Phase 1, the semaphore limits simultaneous upstream inference calls and notifies `execution.onProviderQueued` / `onProviderStarted` so UI state stays synchronized (`Queued` vs `Working`).
- **`withPromiseTimeout` (default `90_000ms` via `LLM_REQUEST_TIMEOUT_MS`):** Wraps `endpoint.infer(...)` with a `setTimeout(...).unref()` rejection timer.
- **`iterateWithIdleTimeout`:** A fixed total-duration timeout breaks valid slow responses, while zero timeout hangs forever on stalled TCP sockets. `iterateWithIdleTimeout` wraps **each `iterator.next()` chunk pull** with `withPromiseTimeout(..., timeoutMs)` and calls `iterator.return()` in `finally` to release streams cleanly on timeout.
- **Stop Checks (`shouldStopExecution`):** Checked before semaphore acquisition, before retry sleeps, and in catch handlers so cancelled/halted sibling runs stop immediately instead of consuming tokens.

---

## 4. Reasoning-Effort Fallback & Provider Spacing

1. **Reasoning Effort Auto-Downgrade (`isReasoningEffortUnsupportedError`):**
   - Requests start with `reasoningEffort: "high"`.
   - If the upstream model rejects `reasoning_effort` / `thinking_budget` as unsupported, `router` stores `cacheKey` (`provider:modelName:baseURL`) in `defaultReasoningEffortModels`, immediately retries **without consuming a retry slot** (`attempt--`), and omits `high` effort on subsequent calls for that model.
2. **OpenAI RPM Spacing (`waitForProviderSlot` & `applyRateLimitCooldown`):**
   - For `openai`, spaces consecutive starts by `OPENAI_MIN_REQUEST_INTERVAL_MS` (`6100ms` ≈ 9.8 req/min for 10 RPM tiers) using a monotonic `nextOpenAIRequestAt` gate.
   - On `429`, `applyRateLimitCooldown(delayMs)` advances `nextOpenAIRequestAt` globally so all concurrent specialists pause together instead of repeatedly hitting the bucket.
3. **Stream Safety Guard (`!emittedAnyEvent`):**
   - `stream()` only retries if **`!emittedAnyEvent`** — once tokens have already yielded into an agent loop, retrying would corrupt partial output. Empty streams (`!attemptEmitted`) explicitly throw so zero-event stalls are retried or surfaced cleanly.

---

## 5. Error Classification & Coalesced Readiness Probe

Once retries exhaust, `classifyProviderError(err)` maps errors into recovery actions:
- **`"provider_config"` (`retryAfterMs: 0`):** Matches `401`, `403`, `404` model not found, or missing/invalid API keys. Halts background probing until Settings are corrected.
- **`"rate_limit"` (`30_000ms`–`300_000ms`):** Matches `429`, `500`/`502`/`503`/`504`, overload/quota errors, timeouts, `ECONNRESET`, `ETIMEDOUT`. Parses `"try again in Xs"` / `"retry after Xs"` across `ms`/`s`/`m` units and enforces a **30-second minimum floor** before re-probing.
- **`"other"`:** Unexpected non-provider failures routed to standard case failure / retry handling.

**Single-Flight `probeReadiness()`:**
- Coalesces concurrent calls onto `this.activeProbe` so multiple paused cases trigger only one lightweight `"OK"` probe (`maxOutputTokens: 16`, capped at `min(llmRequestTimeoutMs(), 25_000)ms`).

---

## 6. Technical Follow-Ups

- **Q:** *"Why wrap `endpoint.stream()` inside `AsyncSemanticEventQueue`?"*  
  **A:** It lets `AsyncSemaphore.run(...)` own the concurrency slot across the *entire lifetime of the async stream* (`pump` loop), release cleanly on early termination, inject synthetic stop messages when halted, and emit `onProviderFailed` at most once (`failureReported`).
