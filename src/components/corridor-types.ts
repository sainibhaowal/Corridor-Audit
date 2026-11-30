import type {
	AnomalyAssessment,
	AuditVerdict,
	CasePauseCheckpoint,
	FxAssessment,
	Money,
	PendingBreakpointDecision,
	TermsAssessment,
	TrajectoryEvent,
	WireAssessment,
} from "@/core/types"

export type ProviderId =
	| "nvidia"
	| "gemini"
	| "groq"
	| "openrouter"
	| "openai"
	| "anthropic"
	| "ollama"

export interface ProviderStatus {
	provider: ProviderId
	label: string
	modelName: string
	modelDisplayName?: string
	modelAliases?: Record<string, string>
	baseURL?: string
	hasKey: boolean
	mode: "live" | "unconfigured"
	discoveredModels?: string[]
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

export interface QueueStats {
	waiting: number
	active: number
	done: number
	failed: number
}

export interface ToolRunState {
	callId: string
	toolName: string
	status: string
	durationMs: number | null
	argsJson?: string
	resultJson?: string
}

export interface AgentRunState {
	name: string
	status: "idle" | "queued" | "running" | "done" | "paused" | "failed"
	startedAt: number
	finishedAt?: number
	segments: Array<{ startedAt: number; endedAt?: number }>
	elapsed: string
	thinking: boolean
	reasoning: string
	streamText: string
	finalText: string
	tools: Record<string, ToolRunState>
	error?: string
	failureSource?: string
}

export interface OverlapSignal {
	left: string
	relation: "contradicts" | "in_sync"
	right: string
	tone: "bad" | "ok" | "warn"
}

export interface CaseStreamEntry {
	caseId: string
	title: string
	corridor: string
	channelLabel?: string
	phase: string
	startedAt: number
	expectedRoles: string[]
	agents: Record<string, AgentRunState>
	events: TrajectoryEvent[]
	overlaps: OverlapSignal[]
	pending: PendingBreakpointDecision | null
	pauseCheckpoint?: CasePauseCheckpoint | null
	verdict: AuditVerdict | null
	technical: unknown
	/** Live case economics. Populated from the persisted case and refreshed as specialists finish. */
	invoiced?: Money
	settled?: Money
	terms?: TermsAssessment | null
	fx?: FxAssessment | null
	wire?: WireAssessment | null
	anomaly?: AnomalyAssessment | null
}

export interface LedgerLogItem {
	timestamp: string
	caseId: string
	summary: string
	tone: string
}

export const PROVIDER_DEFAULT_MODELS: Record<ProviderId, string> = {
	nvidia: "nvidia/nemotron-3.5-super-vl-120b-a12b",
	gemini: "gemini-2.5-flash",
	groq: "llama-3.3-70b-versatile",
	openrouter: "meta-llama/llama-3.3-70b-instruct:free",
	openai: "gpt-6.2-sol",
	anthropic: "claude-sonnet-5-5",
	ollama: "llama4:scout",
}

export const PROVIDER_DEFAULT_URLS: Record<ProviderId, string> = {
	nvidia: "https://integrate.api.nvidia.com/v1",
	gemini: "https://generativelanguage.googleapis.com/v1beta",
	groq: "https://api.groq.com/openai/v1",
	openrouter: "https://openrouter.ai/api/v1",
	openai: "https://api.openai.com/v1",
	anthropic: "https://api.anthropic.com/v1",
	ollama: "http://localhost:11434/v1",
}

export const ORDERED_AGENTS = [
	"TermsAgent",
	"FxBenchmarkAgent",
	"WireDetectiveAgent",
	"DuplicateAnomalyAgent",
	"AuditorAgent",
] as const

export function fmtClientMoney(minor: number, ccy = "USD"): string {
	const upper = (ccy || "USD").toUpperCase()
	const digits = ["JPY", "KRW", "VND"].includes(upper)
		? 0
		: ["BHD", "KWD", "OMR", "JOD", "TND"].includes(upper)
			? 3
			: 2
	const sign = minor < 0 ? "-" : ""
	const absVal = (Math.abs(Number(minor || 0)) / 10 ** digits).toLocaleString("en-US", {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
	})
	const sym: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JPY: "¥" }
	return sym[upper] ? `${sign}${sym[upper]}${absVal}` : `${sign}${absVal} ${upper}`
}

export function verdictBadgeVariant(status: string): "ok" | "violet" | "bad" | "warn" {
	if (status === "CLEAN") return "ok"
	if (status === "ORPHAN_MATCHED") return "violet"
	if (status === "VARIANCE_DETECTED" || status === "ABORTED_BY_OPERATOR") return "bad"
	return "warn"
}

export function verdictStatusLabel(status: string): string {
	if (status === "RECOVERABLE_FEE_VIOLATION") return "Potential Fee Discrepancy"
	if (status === "REVIEW_REQUEST_INVALIDATED") return "Review Request Invalidated"
	return status.replace(/_/g, " ")
}

export function dataTrustLabel(level?: string): string {
	if (level === "VERIFIED_OBSERVED") return "Verified observed sources"
	if (level === "PARTIAL_WITH_ASSUMPTIONS") return "Partial evidence · assumptions applied"
	if (level === "UNVERIFIED_ESTIMATE") return "Incomplete / unverified source evidence"
	return "Supplied evidence"
}
