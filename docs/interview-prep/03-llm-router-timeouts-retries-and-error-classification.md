# Question 03: How LLM Routing, Timeouts, Retries & Error Classification Work

**Primary Source:** [`src/core/llm/providers.ts`](../../src/core/llm/providers.ts)  
**Typical Interview Question:** *"How do you support 7 different LLM providers cleanly, prevent hanging streams, avoid tripping rate limits, and decide when to retry vs. pause vs. fail?"*

---

## 1. The Short Direct Answer (Say This First)

1. **`DynamicEndpointRouter` hides provider differences behind `@mozaik-ai/core`'s `Endpoint` interface**, allowing live provider/model switching via `.env` or Settings UI without restarting agents.
2. **Every inference call passes through bounded concurrency (`AsyncSemaphore`) and dual timeouts** (`withPromiseTimeout` for unary calls, `iterateWithIdleTimeout` per streamed chunk, default `90_000ms`), so a stalled upstream connection never hangs a case indefinitely.
3. **Resilience happens in three layers:**
   - Instant fallback if a model rejects `reasoningEffort: "high"`.
   - Up to `MAX_LLM_ATTEMPTS = 4` short backoff retries on transient errors (`retryDelayMs`) + shared `waitForProviderSlot` cooldown spacing (`OPENAI_MIN_REQUEST_INTERVAL_MS = 6100ms`).
   - Structured classification (`classifyProviderError`) separating `"rate_limit"`, `"provider_config"`, and `"other"`, plus a shared deduplicated `probeReadiness()` check.

---

## 2. Multi-Provider Routing & Runtime Hot-Swapping

`PROVIDER_DEFAULTS` configures 7 providers:
- `nvidia`, `groq`, `openrouter`, `ollama` → mapped via `OpenAIChatCompletions`
- `openai` → mapped via `OpenAIResponses`
- `gemini` → mapped via `GeminiGenerateContent`
- `anthropic` → mapped via `AnthropicMessages`

How config loads (`resolveInitialProviderConfig` & `initCorridorOrchestrator`):
1. Explicit `LLM_PROVIDER` env override, else auto-detects the first configured API key (`nvidia` → `openai` → `gemini` → `anthropic` → `groq` → `openrouter`).
2. Persisted workspace settings (`llm_provider_settings` SQLite table) override env on startup.
3. `createSupportedModelsList()` exposes a single logical slot (`ACTIVE_MODEL_SLOT = "corridor-active-model"`) backed by `router.run` and `router.stream`. Because agents reference the slot rather than hardcoded model IDs, `router.updateConfig(...)` switches provider/model live mid-process!

---

## 3. Concurrency Caps & Stream Idle Timeouts (Why Streams Don't Hang)

- **`AsyncSemaphore` (`maxConcurrent = MAX_CONCURRENT_LLM_CALLS || 3`):** Because 4 specialists run concurrently in Phase 1, unconstrained calls can burst upstream connections. The semaphore queues excess calls, firing `execution.onProviderQueued` / `onProviderStarted` hooks so the UI accurately shows `Queued` vs `Working`!
- **`withPromiseTimeout` (default `90_000ms` via `LLM_REQUEST_TIMEOUT_MS`):** Wraps `endpoint.infer(...)` with a `setTimeout(...).unref()` rejection guard.
- **`iterateWithIdleTimeout`:** A normal single promise timeout breaks valid long streams, whereas *no* timeout hangs forever if a TCP socket silently stalls mid-stream. `iterateWithIdleTimeout` wraps **each `iterator.next()` pull** with `withPromiseTimeout(..., timeoutMs)` and calls `iterator.return()` in `finally` to clean up! If the server stops sending chunks for 90s, it fails cleanly.
- **Early Stop Checks (`shouldStopExecution`):** Before semaphore acquire, before each retry sleep, and on catch, checks `execution.stopRequested` / `shouldStop?.()` so halting a case or sibling agent never keeps orphaned retries burning tokens in the background.

---

## 4. Reasoning-Effort Auto-Downgrade & Provider Spacing

1. **Reasoning Effort Fallback (`isReasoningEffortUnsupportedError`):**
   - Requests initially try `reasoningEffort: "high"`.
   - If the target model rejects `reasoning_effort` / `thinking_budget` as unsupported, `router` caches `cacheKey` (`provider:modelName:baseURL`) in `defaultReasoningEffortModels`, immediately retries **without consuming a retry attempt** (`attempt--`), and disables `high` effort on future requests for that model!
2. **OpenAI RPM Pacing (`waitForProviderSlot` & `applyRateLimitCooldown`):**
   - For `openai`, spaces consecutive starts by `OPENAI_MIN_REQUEST_INTERVAL_MS` (`6100ms` ≈ 9.8 req/min for 10 RPM developer tiers) using a monotonic `nextOpenAIRequestAt` schedule.
   - When a `429` arrives, `applyRateLimitCooldown(delayMs)` pushes `nextOpenAIRequestAt` forward globally so **all concurrent specialists pause** instead of slamming into the same bucket simultaneously.
3. **Stream Safety Guard (`!emittedAnyEvent`):**
   - In `stream()`, retries only happen if **`!emittedAnyEvent`**. Once partial tokens have already yielded downstream into an agent loop, retrying silently would corrupt the stream state. Also, an empty stream (`!attemptEmitted`) explicitly throws so zero-event stalls are retried/caught rather than treated as success.

---

## 5. Error Classification & Deduplicated Readiness Probe

When retries are exhausted and an error reaches `classifyProviderError(err)`:
- **`"provider_config"` (`retryAfterMs: 0`):** Matches `401`, `403`, `404` model not found, missing/invalid/incorrect API key. Tells the orchestrator **not to auto-poll** — wait for user Settings fix.
- **`"rate_limit"` (`30_000ms` to `300_000ms`):** Matches `429`, `500`/`502`/`503`/`504`, quota/overload, `timeout`, `ECONNRESET`, `ETIMEDOUT`. Extracts `"try again in Xs"` or `"retry after Xs"` with unit parsing (`ms`/`s`/`m`) and enforces a **30-second minimum floor** so recovery doesn't immediately re-trip rolling TPM windows.
- **`"other"`:** Unexpected errors (payload/parser bugs, etc.) that follow standard failure/dead-letter paths.

**Shared `probeReadiness()`:**
- Checks `if (this.activeProbe) return this.activeProbe` (in-flight coalescing / single-flight pattern) so concurrent pulse checks share one `"OK"` call capped at `min(llmRequestTimeoutMs(), 25_000)ms` and `maxOutputTokens: 16` (minimal token cost).

---

## 6. Quick Follow-Up Cheat Sheet

- **Q:** *"Why did you use an async generator + `AsyncSemanticEventQueue` in `stream()` instead of returning `endpoint.stream()` directly?"*  
  **A:** Wrapping inside `AsyncSemanticEventQueue` lets the `AsyncSemaphore` own the concurrency slot for the *entire lifetime of the stream* (`pump` inside `semaphore.run(...)`), cleanly release the slot on early abort or completion, inject synthetic stop messages if halted, and trigger `onProviderFailed` exactly once (`failureReported`).
