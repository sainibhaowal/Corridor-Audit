import {
	AnthropicMessages,
	type Endpoint,
	GeminiGenerateContent,
	type InferenceInput,
	type InferenceOutput,
	type InferenceRunner,
	ModelMessageItem,
	OpenAIChatCompletions,
	OpenAIResponses,
	SemanticEvent,
	supportedModels,
} from "@mozaik-ai/core"
import { getAgentExecutionContext } from "@/runtime/trajectory-context"

type GenerativeModel = (typeof supportedModels)[number]

export type ProviderId =
	| "nvidia"
	| "gemini"
	| "groq"
	| "openrouter"
	| "openai"
	| "anthropic"
	| "ollama"

export interface ActiveProviderConfig {
	provider: ProviderId
	modelName: string
	apiKey?: string
	baseURL?: string
	autoDetectedFromEnv: boolean
}

export const ACTIVE_MODEL_SLOT = "corridor-active-model"

export const PROVIDER_DEFAULTS: Record<
	ProviderId,
	{ label: string; defaultModel: string; baseURL?: string; envVar?: string }
> = {
	nvidia: {
		label: "NVIDIA",
		defaultModel: "nvidia/nemotron-3.5-super-vl-120b-a12b",
		baseURL: "https://integrate.api.nvidia.com/v1",
		envVar: "NVIDIA_API_KEY",
	},
	gemini: {
		label: "Gemini",
		defaultModel: "gemini-2.5-flash",
		baseURL: "https://generativelanguage.googleapis.com/v1beta",
		envVar: "GEMINI_API_KEY",
	},
	groq: {
		label: "Groq",
		defaultModel: "llama-3.3-70b-versatile",
		baseURL: "https://api.groq.com/openai/v1",
		envVar: "GROQ_API_KEY",
	},
	openrouter: {
		label: "OpenRouter",
		defaultModel: "meta-llama/llama-3.3-70b-instruct:free",
		baseURL: "https://openrouter.ai/api/v1",
		envVar: "OPENROUTER_API_KEY",
	},
	openai: {
		label: "OpenAI",
		defaultModel: "gpt-6.2-sol",
		baseURL: "https://api.openai.com/v1",
		envVar: "OPENAI_API_KEY",
	},
	anthropic: {
		label: "Anthropic",
		defaultModel: "claude-sonnet-5-5",
		baseURL: "https://api.anthropic.com/v1",
		envVar: "ANTHROPIC_API_KEY",
	},
	ollama: {
		label: "Ollama",
		defaultModel: "llama4:scout",
		baseURL: "http://localhost:11434/v1",
	},
}

export function resolveInitialProviderConfig(): ActiveProviderConfig {
	const explicit = (process.env.LLM_PROVIDER || "").trim().toLowerCase() as ProviderId | ""

	const build = (provider: ProviderId, autoDetectedFromEnv: boolean): ActiveProviderConfig => {
		const meta = PROVIDER_DEFAULTS[provider]
		const upper = provider.toUpperCase()
		const modelName =
			process.env.LLM_MODEL ||
			process.env[`${upper}_MODEL`] ||
			(provider === "ollama" ? process.env.OLLAMA_MODEL : undefined) ||
			meta.defaultModel
		const apiKey =
			process.env.LLM_API_KEY ||
			(meta.envVar ? process.env[meta.envVar] : undefined) ||
			(provider === "ollama" ? "ollama-local" : undefined)
		const baseURL =
			provider === "ollama"
				? process.env.OLLAMA_BASE_URL || meta.baseURL
				: meta.baseURL

		return { provider, modelName, apiKey, baseURL, autoDetectedFromEnv }
	}

	if (explicit && explicit in PROVIDER_DEFAULTS) {
		return build(explicit, false)
	}

	const detectionOrder: Array<{ provider: ProviderId; keyEnv: string }> = [
		{ provider: "nvidia", keyEnv: "NVIDIA_API_KEY" },
		{ provider: "openai", keyEnv: "OPENAI_API_KEY" },
		{ provider: "gemini", keyEnv: "GEMINI_API_KEY" },
		{ provider: "anthropic", keyEnv: "ANTHROPIC_API_KEY" },
		{ provider: "groq", keyEnv: "GROQ_API_KEY" },
		{ provider: "openrouter", keyEnv: "OPENROUTER_API_KEY" },
	]

	for (const entry of detectionOrder) {
		if (process.env[entry.keyEnv]?.trim()) {
			return build(entry.provider, true)
		}
	}

	return build("nvidia", true)
}

class AsyncSemaphore {
	private current = 0
	private queue: Array<() => void> = []

	constructor(private readonly maxConcurrent: number) {}

	async run<T>(fn: () => Promise<T>, onQueued?: () => void, onAcquired?: () => void): Promise<T> {
		if (this.current >= this.maxConcurrent) {
			onQueued?.()
			await new Promise<void>((res) => this.queue.push(res))
		} else {
			this.current++
		}
		try {
			onAcquired?.()
			return await fn()
		} finally {
			const next = this.queue.shift()
			if (next) next()
			else this.current--
		}
	}
}

class AsyncSemanticEventQueue implements AsyncIterable<SemanticEvent> {
	private readonly values: SemanticEvent[] = []
	private readonly waiters: Array<() => void> = []
	private ended = false
	private failure: unknown

	push(event: SemanticEvent): void {
		if (this.ended) return
		this.values.push(event)
		this.waiters.shift()?.()
	}

	close(error?: unknown): void {
		if (this.ended) return
		this.ended = true
		this.failure = error
		for (const wake of this.waiters.splice(0)) wake()
	}

	[Symbol.asyncIterator](): AsyncIterator<SemanticEvent> {
		return {
			next: async () => {
				while (this.values.length === 0 && !this.ended) await new Promise<void>((resolve) => this.waiters.push(resolve))
				const value = this.values.shift()
				if (value) return { value, done: false }
				if (this.failure !== undefined) throw this.failure
				return { value: undefined, done: true }
			},
		}
	}
}

function createEndpoint(cfg: ActiveProviderConfig): Endpoint {
	switch (cfg.provider) {
		case "gemini":
			return new GeminiGenerateContent(undefined, { apiKey: cfg.apiKey })
		case "anthropic":
			return new AnthropicMessages(undefined, { apiKey: cfg.apiKey })
		case "openai":
			return new OpenAIResponses(undefined, { baseURL: cfg.baseURL, apiKey: cfg.apiKey })
		case "nvidia":
		case "groq":
		case "openrouter":
		case "ollama":
		default:
			return new OpenAIChatCompletions(undefined, {
				baseURL: cfg.baseURL,
				apiKey: cfg.apiKey || "ollama-local",
			})
	}
}

function isRetryableError(err: unknown): boolean {
	const msg = err instanceof Error ? err.message : String(err)
	return /\b(429|500|502|503|504|rate limit|timeout|ECONNRESET|ETIMEDOUT)\b/i.test(msg)
}

function retryDelayMs(err: unknown, attempt: number): number {
	const msg = err instanceof Error ? err.message : String(err)
	if (/rate.?limit|\b429\b/i.test(msg)) {
		const retryIn = msg.match(/(?:try again in|retry after)\s*(\d+(?:\.\d+)?)\s*(ms|msec|milliseconds?|s|sec|seconds?|m|min|minutes?)\b/i)
		if (retryIn) {
			const value = Number(retryIn[1])
			const unit = retryIn[2].toLowerCase()
			const multiplier = /^(?:ms|msec|milliseconds?)$/.test(unit) ? 1 : /^(?:m|min|minutes?)$/.test(unit) ? 60_000 : 1000
			return Math.ceil(value * multiplier) + 400 + Math.floor(Math.random() * 600)
		}
		return Math.min(15_000, 3_000 * 2 ** attempt) + Math.floor(Math.random() * 500)
	}
	return 1200 * 2 ** attempt
}

function isReasoningEffortUnsupportedError(err: unknown): boolean {
	const msg = err instanceof Error ? err.message : String(err)
	return /reason(?:ing)?[_\s-]*(?:effort|budget)|thinking[_\s-]*(?:level|budget)/i.test(msg) &&
		/unsupported|not supported|does not support|not available|invalid|unrecognized|unknown|only supports|set .* to ['"]?(?:none|default)/i.test(msg)
}

function sleep(ms: number): Promise<void> {
	return new Promise((r) => setTimeout(r, ms))
}

function stoppedInferenceOutput(): InferenceOutput {
	return {
		items: [ModelMessageItem.rehydrate({ text: "This agent run has already stopped." })],
		tokenUsage: undefined,
		rowResponse: null,
	}
}

function stoppedInferenceEvent(model: string): SemanticEvent {
	return new SemanticEvent("inference.output", model, new Date(), stoppedInferenceOutput())
}

function shouldStopExecution(execution: ReturnType<typeof getAgentExecutionContext>): boolean {
	return Boolean(execution?.stopRequested || execution?.shouldStop?.())
}

export async function discoverModelsForProvider(params: {
	provider: ProviderId
	apiKey?: string
	baseURL?: string
}): Promise<string[]> {
	const defaults = PROVIDER_DEFAULTS[params.provider]
	const baseUrl = normalizeProviderBaseUrl(params.baseURL?.trim() || defaults.baseURL || "")
	const apiKey = params.apiKey?.trim()

	if (!apiKey && params.provider !== "ollama") {
		throw new Error(`Enter an API key for ${defaults.label} to discover models.`)
	}

	const headers = new Headers({ Accept: "application/json" })
	let url: string
	if (params.provider === "gemini") {
		url = providerResourceUrl(baseUrl, "/models")
		if (apiKey) headers.set("x-goog-api-key", apiKey)
	} else if (params.provider === "anthropic") {
		url = providerResourceUrl(baseUrl, "/models")
		if (apiKey) headers.set("x-api-key", apiKey)
		headers.set("anthropic-version", "2023-06-01")
	} else if (params.provider === "ollama") {
		// Ollama's native tags endpoint is the canonical inventory API; its
		// OpenAI-compatible /v1/models endpoint is not implemented consistently.
		url = ollamaTagsUrl(baseUrl)
	} else {
		url = providerResourceUrl(baseUrl, "/models")
		if (apiKey) headers.set("Authorization", `Bearer ${apiKey}`)
	}

	let response: Response
	try {
		response = await fetch(url, { headers, signal: AbortSignal.timeout(12_000) })
	} catch (error) {
		if (error instanceof Error && error.name === "TimeoutError") {
			throw new Error(`${defaults.label} model discovery timed out after 12 seconds. Check the provider URL and network.`)
		}
		throw new Error(`${defaults.label} could not be reached. Check the provider URL, network, and local service status.`)
	}

	if (!response.ok) {
		const reason = response.status === 401 || response.status === 403
			? "The API key is invalid or does not have permission to list models."
			: response.status === 404
				? "The model-list endpoint was not found. Check the provider base URL."
				: response.status === 429
					? "The provider rate-limited model discovery. Wait briefly and retry."
					: `The provider returned HTTP ${response.status}.`
		throw new Error(`${defaults.label} model discovery failed. ${reason}`)
	}

	let json: unknown
	try {
		json = await response.json()
	} catch {
		throw new Error(`${defaults.label} returned an invalid model-list response.`)
	}
	const record = isRecord(json) ? json : {}
	if (params.provider === "gemini") {
		const models = Array.isArray(record.models) ? record.models : []
		return uniqueSorted(models.flatMap((entry) => {
			if (!isRecord(entry)) return []
			const methods = Array.isArray(entry.supportedGenerationMethods)
				? entry.supportedGenerationMethods.filter((method): method is string => typeof method === "string")
				: undefined
			if (methods && !methods.includes("generateContent")) return []
			return typeof entry.name === "string" ? [entry.name.replace(/^models\//, "")] : []
		}))
	}
	if (params.provider === "ollama") {
		const models = Array.isArray(record.models) ? record.models : []
		return uniqueSorted(models.flatMap((entry) =>
			isRecord(entry) && typeof entry.name === "string" ? [entry.name] : [],
		))
	}

	const data = Array.isArray(record.data) ? record.data : []
	const models = Array.isArray(record.models) ? record.models : []
	return uniqueSorted([
		...data.flatMap((entry) => isRecord(entry) && typeof entry.id === "string" ? [entry.id] : []),
		...models.flatMap((entry) => isRecord(entry)
			? [typeof entry.id === "string" ? entry.id : typeof entry.name === "string" ? entry.name : ""]
			: []),
	])
}

function normalizeProviderBaseUrl(value: string): string {
	return value.trim().replace(/\/+$/, "")
}

function providerResourceUrl(baseUrl: string, resource: string): string {
	return `${baseUrl.endsWith(resource) ? baseUrl : `${baseUrl}${resource}`}`
}

function ollamaTagsUrl(baseUrl: string): string {
	const withoutOpenAiPath = baseUrl.replace(/\/v1(?:\/.*)?$/, "")
	return providerResourceUrl(withoutOpenAiPath, "/api/tags")
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

function uniqueSorted(values: string[]): string[] {
	return [...new Set(values.map((value) => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))
}

export function formatModelDisplayName(modelId: string): string {
	const raw = modelId.trim()
	if (!raw) return ""
	const withoutOrg = raw.includes("/") ? raw.split("/").slice(1).join("/") : raw
	const [core, tag] = withoutOrg.split(":")
	const tokens = core.split(/[-_]+/).filter(Boolean)
	const formatted = tokens
		.map((tok) => {
			if (/^(gpt|vl|xl|lpu|oss|ai)$/i.test(tok)) return tok.toUpperCase()
			if (/^\d+(\.\d+)?[bmkt]?$/i.test(tok) || /^a\d+[bm]$/i.test(tok)) return tok.toUpperCase()
			if (/^v\d+/i.test(tok)) return tok.toLowerCase()
			return tok.charAt(0).toUpperCase() + tok.slice(1)
		})
		.join(" ")
	return tag ? `${formatted} (${tag.charAt(0).toUpperCase() + tag.slice(1)})` : formatted
}

export class DynamicEndpointRouter implements InferenceRunner {
	private config: ActiveProviderConfig
	private readonly semaphore: AsyncSemaphore
	private readonly defaultReasoningEffortModels = new Set<string>()
	private nextOpenAIRequestAt = 0
	private discoveredModels: string[] = []
	private modelAliases: Record<string, string> = {}

	constructor(initialConfig: ActiveProviderConfig, maxConcurrent = 3) {
		this.config = initialConfig
		this.semaphore = new AsyncSemaphore(Math.max(1, maxConcurrent))
		this.discoveredModels = []
	}

	getConfig(): ActiveProviderConfig {
		return { ...this.config }
	}

	private reasoningCacheKey(): string {
		return `${this.config.provider}:${this.config.modelName}:${this.config.baseURL || ""}`
	}

	private async waitForProviderSlot(): Promise<void> {
		if (this.config.provider !== "openai") return
		const configuredInterval = Number(process.env.OPENAI_MIN_REQUEST_INTERVAL_MS ?? "6100")
		const intervalMs = Number.isFinite(configuredInterval) ? Math.max(0, configuredInterval) : 6100
		const now = Date.now()
		const startAt = Math.max(now, this.nextOpenAIRequestAt)
		this.nextOpenAIRequestAt = startAt + intervalMs
		if (startAt > now) await sleep(startAt - now)
	}

	private requestWithReasoningEffort(request: InferenceInput, high: boolean): InferenceInput {
		return {
			...request,
			model: this.config.modelName,
			maxOutputTokens: request.maxOutputTokens ?? 4096,
			reasoningEffort: high ? "high" : undefined,
		}
	}

	setDiscoveredModels(models: string[]): void {
		const unique = [...new Set(models.filter(Boolean))]
		this.discoveredModels = unique
	}

	getPublicStatus(): {
		provider: ProviderId
		label: string
		modelName: string
		modelDisplayName: string
		modelAliases: Record<string, string>
		baseURL?: string
		hasKey: boolean
		mode: "live" | "unconfigured"
		discoveredModels: string[]
	} {
		const hasKey = Boolean(this.config.apiKey || this.config.provider === "ollama")
		const modelDisplayName =
			this.modelAliases[this.config.modelName] || formatModelDisplayName(this.config.modelName)
		return {
			provider: this.config.provider,
			label: PROVIDER_DEFAULTS[this.config.provider].label,
			modelName: this.config.modelName,
			modelDisplayName,
			modelAliases: { ...this.modelAliases },
			baseURL: this.config.baseURL || PROVIDER_DEFAULTS[this.config.provider].baseURL,
			hasKey,
			mode: hasKey ? "live" : "unconfigured",
			discoveredModels: [...this.discoveredModels],
		}
	}

	updateConfig(next: {
		provider: ProviderId
		modelName?: string
		modelDisplayName?: string
		apiKey?: string
		baseURL?: string
	}): void {
		const defaults = PROVIDER_DEFAULTS[next.provider]
		const envKey = defaults.envVar ? process.env[defaults.envVar]?.trim() : undefined
		const resolvedKey =
			next.apiKey?.trim() ||
			(next.provider === this.config.provider ? this.config.apiKey : undefined) ||
			envKey ||
			(next.provider === "ollama" ? "ollama-local" : undefined)

		const nextModelName = next.modelName?.trim() || defaults.defaultModel
		if (next.modelDisplayName?.trim()) {
			this.modelAliases[nextModelName] = next.modelDisplayName.trim()
		}

		this.config = {
			provider: next.provider,
			modelName: nextModelName,
			apiKey: resolvedKey,
			baseURL: next.baseURL?.trim() || defaults.baseURL,
			autoDetectedFromEnv: false,
		}
	}

	createSupportedModelsList(): GenerativeModel[] {
		const endpoint: Endpoint = {
			endpointMapper: {
				toRequest: (i) => i,
				toResponse: (r) => r as InferenceOutput,
			},
			infer: (input) => this.run(input),
			stream: (input) => this.stream(input),
		}

		return [
			{
				name: ACTIVE_MODEL_SLOT,
				supportsStreaming: true,
				supportsFunctionCalling: true,
				supportsReasoning: true,
				supportsStructuredOutput: false,
				defaultMaxOutputTokens: 4096,
				endpoint,
			} as unknown as GenerativeModel,
		]
	}

	async run(request: InferenceInput): Promise<InferenceOutput> {
		const execution = getAgentExecutionContext()
		if (shouldStopExecution(execution)) return stoppedInferenceOutput()
		if (!this.config.apiKey && this.config.provider !== "ollama") {
			const error = new Error(
				`Missing API key for ${PROVIDER_DEFAULTS[this.config.provider].label}. Set an API key in .env or open Settings to configure a live LLM provider.`,
			)
			if (execution?.onProviderFailed) {
				execution.onProviderFailed(error)
				return stoppedInferenceOutput()
			}
			throw error
		}

		try {
		return await this.semaphore.run(async () => {
			const endpoint = createEndpoint(this.config)
			const cacheKey = this.reasoningCacheKey()
			let requestHighEffort = !this.defaultReasoningEffortModels.has(cacheKey)

			for (let attempt = 0; attempt < 3; attempt++) {
				try {
					await this.waitForProviderSlot()
					return await endpoint.infer(this.requestWithReasoningEffort(request, requestHighEffort))
				} catch (err) {
					if (requestHighEffort && isReasoningEffortUnsupportedError(err)) {
						this.defaultReasoningEffortModels.add(cacheKey)
						requestHighEffort = false
						attempt--
						continue
					}
					if (attempt < 2 && isRetryableError(err)) {
						await sleep(retryDelayMs(err, attempt))
						continue
					}
					throw err
				}
			}
			throw new Error("Exhausted inference retries")
		}, execution?.onProviderQueued, execution?.onProviderStarted)
		} catch (error) {
			if (execution?.onProviderFailed) {
				execution.onProviderFailed(error)
				return stoppedInferenceOutput()
			}
			throw error
		}
	}

	async *stream(request: InferenceInput): AsyncGenerator<SemanticEvent> {
		const execution = getAgentExecutionContext()
		if (shouldStopExecution(execution)) {
			yield stoppedInferenceEvent(this.config.modelName)
			return
		}
		if (!this.config.apiKey && this.config.provider !== "ollama") {
			const error = new Error(
				`Missing API key for ${PROVIDER_DEFAULTS[this.config.provider].label}. Set an API key in .env or open Settings to configure a live LLM provider.`,
			)
			if (execution?.onProviderFailed) {
				execution.onProviderFailed(error)
				yield stoppedInferenceEvent(this.config.modelName)
				return
			}
			throw error
		}

		const events = new AsyncSemanticEventQueue()
		let emittedAnyEvent = false
		const pump = this.semaphore.run(async () => {
			const cacheKey = this.reasoningCacheKey()
			let requestHighEffort = !this.defaultReasoningEffortModels.has(cacheKey)
			for (let attempt = 0; attempt < 3; attempt++) {
				try {
					const endpoint = createEndpoint(this.config)
					let attemptEmitted = false
					await this.waitForProviderSlot()
					for await (const event of endpoint.stream(this.requestWithReasoningEffort(request, requestHighEffort))) {
						attemptEmitted = true
						emittedAnyEvent = true
						events.push(event)
					}
					if (!attemptEmitted) throw new Error("Provider stream ended without returning any response events.")
					events.close()
					return
				} catch (error) {
					if (requestHighEffort && !emittedAnyEvent && isReasoningEffortUnsupportedError(error)) {
						this.defaultReasoningEffortModels.add(cacheKey)
						requestHighEffort = false
						attempt--
						continue
					}
					if (attempt < 2 && !emittedAnyEvent && isRetryableError(error)) {
						await sleep(retryDelayMs(error, attempt))
						continue
					}
					throw error
				}
			}
			throw new Error("Exhausted inference retries")
		}, execution?.onProviderQueued, execution?.onProviderStarted).catch((error: unknown) => {
			if (execution?.onProviderFailed) {
				execution.onProviderFailed(error)
				events.push(stoppedInferenceEvent(this.config.modelName))
				events.close()
			} else {
				events.close(error)
			}
		})

		try {
			for await (const event of events) yield event
			await pump
		} catch (error) {
			execution?.onProviderFailed?.(error)
			throw error
		}
	}

	async testConnection(): Promise<{ ok: boolean; message: string; latencyMs: number }> {
		const start = Date.now()
		if (!this.config.apiKey && this.config.provider !== "ollama") {
			return {
				ok: false,
				message: `Missing API key for ${PROVIDER_DEFAULTS[this.config.provider].label}.`,
				latencyMs: Date.now() - start,
			}
		}

		try {
			const endpoint = createEndpoint(this.config)
			const { ModelContext, UserMessageItem } = await import("@mozaik-ai/core")
			const ctx = ModelContext.create().addContextItem(UserMessageItem.create("Reply with exactly: OK"))
			const request: InferenceInput = {
				model: this.config.modelName,
				maxOutputTokens: 256,
				context: ctx,
			}
			const cacheKey = this.reasoningCacheKey()
			let res: InferenceOutput
			try {
				await this.waitForProviderSlot()
				res = await endpoint.infer(this.requestWithReasoningEffort(request, !this.defaultReasoningEffortModels.has(cacheKey)))
			} catch (err) {
				if (!isReasoningEffortUnsupportedError(err)) throw err
				this.defaultReasoningEffortModels.add(cacheKey)
				await this.waitForProviderSlot()
				res = await endpoint.infer(this.requestWithReasoningEffort(request, false))
			}
			const txt =
				res.items.find((i): i is ModelMessageItem => i instanceof ModelMessageItem)?.content.text || "Connected"
			return {
				ok: true,
				message: `${this.config.provider} (${this.config.modelName}) replied: ${txt.slice(0, 60)}`,
				latencyMs: Date.now() - start,
			}
		} catch (err) {
			return {
				ok: false,
				message: err instanceof Error ? err.message : String(err),
				latencyMs: Date.now() - start,
			}
		}
	}
}
