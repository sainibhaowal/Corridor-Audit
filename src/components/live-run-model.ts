import { computeCentProofVarianceMinor, computeRecoverableOurViolationMinor } from "@/core/money"
import type { AuditVerdict, TrajectoryEvent } from "@/core/types"
import type { CaseStreamEntry } from "./corridor-types"
import { fmtClientMoney, verdictStatusLabel } from "./corridor-types"

export type AgentKey = "auditor" | "terms" | "fx" | "wire" | "anomaly"
export type AgentDisplayStatus = "standby" | "queued" | "running" | "done" | "paused" | "failed"
export type RunStageId = "intake" | "plan" | "specialists" | "crosscheck" | "verdict"
export type StageState = "done" | "active" | "pending" | "blocked"
export type Tone = "neutral" | "info" | "ok" | "warn" | "bad"

export const AGENT_META: Record<
	AgentKey,
	{ name: string; label: string; short: string; role: string; startLine: string }
> = {
	auditor: {
		name: "AuditorAgent",
		label: "Lead Auditor",
		short: "LEAD",
		role: "Orchestration · cross-check · verdict",
		startLine: "Reading the case and selecting the specialist team for this corridor.",
	},
	terms: {
		name: "TermsAgent",
		label: "Terms & Contract",
		short: "TERMS",
		role: "Clause · IBAN/BIC · withholding tax",
		startLine: "Reading contract terms, validating banking identifiers, and checking the fee clause.",
	},
	fx: {
		name: "FxBenchmarkAgent",
		label: "FX Benchmark",
		short: "FX",
		role: "ECB mid-market · applied spread",
		startLine: "Fetching the ECB reference rate and measuring the applied-rate spread.",
	},
	wire: {
		name: "WireDetectiveAgent",
		label: "Wire Forensics",
		short: "WIRE",
		role: "Fees · repair · orphan matching",
		startLine: "Parsing the wire, isolating deductions, and matching remittance references.",
	},
	anomaly: {
		name: "DuplicateAnomalyAgent",
		label: "Anomaly Scan",
		short: "ANOMALY",
		role: "Duplicates · beneficiary changes",
		startLine: "Scanning for duplicate wires and beneficiary-account changes.",
	},
}

export const AGENT_ORDER: AgentKey[] = ["auditor", "terms", "fx", "wire", "anomaly"]
export const SPECIALIST_ORDER: AgentKey[] = ["terms", "fx", "wire", "anomaly"]

export const STAGE_META: Array<{ id: RunStageId; label: string; short: string }> = [
	{ id: "intake", label: "Ingest & normalize", short: "INGEST" },
	{ id: "plan", label: "Lead agent planning", short: "PLAN" },
	{ id: "specialists", label: "Parallel specialists", short: "SPECIALISTS" },
	{ id: "crosscheck", label: "Cross-check & cent proof", short: "CROSS-CHECK" },
	{ id: "verdict", label: "Verdict & ledger", short: "VERDICT" },
]

const ROLE_TO_KEY: Record<string, AgentKey> = {
	auditor: "auditor",
	AuditorAgent: "auditor",
	terms: "terms",
	TermsAgent: "terms",
	fx: "fx",
	FxBenchmarkAgent: "fx",
	wire: "wire",
	WireDetectiveAgent: "wire",
	anomaly: "anomaly",
	DuplicateAnomalyAgent: "anomaly",
}

const TOOL_LABELS: Record<string, string> = {
	delegate_subagents: "Delegate specialist agents",
	verify_settlement_balance: "Verify settlement balance",
	verify_citations_integrity: "Verify citation integrity",
	simulate_corridor_replay: "Simulate corridor replay",
	finalize_settlement_action: "Finalize settlement action",
	rerun_specialist_agent: "Re-run specialist agent",
	get_invoice_record: "Load invoice record",
	verify_invoice_line_items: "Verify invoice line items",
	validate_iban_bic_format: "Validate IBAN / BIC",
	compute_tax_withholding: "Compute withholding tax",
	evaluate_fee_clause: "Evaluate fee clause",
	fetch_ecb_mid_market_rate: "Fetch ECB reference rate",
	normalize_currency_amount: "Normalize currency amount",
	compute_fx_spread_minor: "Compute FX spread",
	benchmark_corridor_fees: "Benchmark corridor fees",
	parse_wire_record: "Parse wire record",
	detect_repair_and_lifting_fees: "Detect repair & lifting fees",
	match_orphan_wire: "Match orphan wire",
	reconcile_split_payments: "Reconcile split payments",
	scan_duplicate_wires: "Scan duplicate wires",
	check_vendor_bank_change: "Check vendor bank change",
	screen_corridor_compliance: "Screen corridor compliance",
}

export interface RunStage {
	id: RunStageId
	label: string
	short: string
	state: StageState
	detail: string
}

export interface AgentCardModel {
	key: AgentKey
	name: string
	label: string
	short: string
	role: string
	status: AgentDisplayStatus
	statusLabel: string
	toolCount: number
	doneToolCount: number
	elapsed?: string
	activity: string
	narration: string
	isLead: boolean
	isExpected: boolean
	progress: number
	failureSource?: string
	lastAt?: string
}

export type TimelineItem =
	| {
			kind: "phase"
			id: string
			at: string
			label: string
			detail?: string
			stage: RunStageId
	  }
	| {
			kind: "message"
			id: string
			at: string
			agent?: AgentKey
			title: string
			text: string
			tone: Tone
			tag?: string
			sourceKind: TrajectoryEvent["kind"]
	  }
	| {
			kind: "tool"
			id: string
			at: string
			agent: AgentKey
			callId: string
			toolName: string
			label: string
			status: string
			tone: Tone
			durationMs?: number
			summary: string
			argsJson?: string
			resultJson?: string
	  }

export interface RunMoney {
	currency: string
	invoicedMinor?: number
	invoicedCurrency?: string
	settledMinor?: number
	settledCurrency?: string
	fxSpreadMinor?: number
	fxSpreadBps?: number
	recoverableMinor?: number
	varianceMinor?: number
	hasAny: boolean
}

export interface RunOverview {
	statusLabel: string
	statusTone: Tone
	phaseLabel: string
	elapsed: string
	activeCount: number
	doneCount: number
	expectedCount: number
	eventCount: number
}

export function agentKeyFromName(name?: string): AgentKey | undefined {
	if (!name) return undefined
	return ROLE_TO_KEY[name]
}

export function friendlyTool(name: string): string {
	return TOOL_LABELS[name] ?? name.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function formatDuration(ms: number): string {
	const safe = Math.max(0, ms)
	if (safe < 1000) return `${Math.round(safe)}ms`
	if (safe < 60_000) return `${(safe / 1000).toFixed(1)}s`
	const minutes = Math.floor(safe / 60_000)
	const seconds = Math.round((safe % 60_000) / 1000)
	return `${minutes}m ${String(seconds).padStart(2, "0")}s`
}

export function formatClockTime(iso?: string): string {
	if (!iso) return "--:--:--"
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return "--:--:--"
	return date.toLocaleTimeString("en-GB", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

export function relativeRunTime(iso: string | undefined, startedAt: number): string {
	if (!iso) return "--:--"
	const at = Date.parse(iso)
	if (!Number.isFinite(at)) return "--:--"
	const seconds = Math.max(0, Math.round((at - startedAt) / 1000))
	return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
}

export function formatPhase(phase?: string): string {
	if (!phase) return "Run update"
	const parallel = phase.match(/PHASE\s+1\s*·\s*(\d+)\s+PARALLEL\s+SUBAGENTS?\s+HIRED/i)
	if (parallel) return `${parallel[1]} specialist${parallel[1] === "1" ? "" : "s"} hired`
	if (/LEAD AGENT PLANNING/i.test(phase)) return "Lead agent planning"
	if (/SPECIALISTS IN PARALLEL/i.test(phase)) return "Parallel specialist audit"
	if (/CROSS-CHECK/i.test(phase)) return "Cross-check & cent proof"
	if (/TARGETED RE-RUN/i.test(phase)) {
		const attempt = phase.match(/ATTEMPT\s+(\d+)/i)
		return attempt ? `Targeted re-run · attempt ${attempt[1]}` : "Targeted re-run"
	}
	return phase.replace(/^PHASE\s+\d+\s*·\s*/i, "").toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase())
}

export function stageForPhase(phase?: string): RunStageId {
	if (!phase) return "plan"
	if (/PLANNING/i.test(phase)) return "plan"
	if (/SPECIALIST|SUBAGENT|RE-RUN/i.test(phase)) return "specialists"
	if (/CROSS-CHECK/i.test(phase)) return "crosscheck"
	return "plan"
}

function phaseDetail(event: TrajectoryEvent): string | undefined {
	const text = event.text?.trim()
	if (text) {
		const rationale = text.includes("—") ? text.split("—").slice(1).join("—").trim() : ""
		if (rationale) return rationale
		if (!/^AuditorAgent hired/i.test(text)) return text
	}
	if (/LEAD AGENT PLANNING/i.test(event.phase ?? "")) return "Selecting the minimum specialist team for this corridor."
	if (/CROSS-CHECK/i.test(event.phase ?? "")) return "Reconciling balances, citations, and the replay scenario."
	if (/TARGETED RE-RUN/i.test(event.phase ?? "")) return "The lead auditor requested a focused specialist re-run."
	return undefined
}

export function latestRunEvents(events: TrajectoryEvent[]): TrajectoryEvent[] {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		if (events[index]?.kind === "case.queued") {
			return events.slice(index)
		}
	}
	return events
}

function eventTimestampMs(event?: TrajectoryEvent): number | undefined {
	if (!event?.timestamp) return undefined
	const parsed = Date.parse(event.timestamp)
	return Number.isFinite(parsed) ? parsed : undefined
}

function latestRunTerminalAt(entry: CaseStreamEntry, runEvents: TrajectoryEvent[]): number | undefined {
	if (entry.verdict?.completedAt) {
		const completedMs = Date.parse(entry.verdict.completedAt)
		if (Number.isFinite(completedMs)) return completedMs
	}
	if (entry.pauseCheckpoint?.pausedAt) {
		const pausedMs = Date.parse(entry.pauseCheckpoint.pausedAt)
		if (Number.isFinite(pausedMs)) return pausedMs
	}
	const failureEvent = [...runEvents].reverse().find((event) => event.kind === "agent.failed" || event.kind === "error")
	if (failureEvent) {
		return eventTimestampMs(failureEvent) ?? eventTimestampMs(runEvents[runEvents.length - 1]) ?? entry.startedAt
	}
	return undefined
}

export function deriveRunStages(entry: CaseStreamEntry | null): RunStage[] {
	if (!entry) {
		return STAGE_META.map((stage) => ({ ...stage, state: "pending" as StageState, detail: "Waiting for a case" }))
	}

	const events = latestRunEvents(entry.events)
	const phases = events.filter((event) => event.kind === "phase.changed").map((event) => event.phase ?? "")
	const expected = entry.expectedRoles
	const specialistsStarted = SPECIALIST_ORDER.some((key) => Boolean(entry.agents[AGENT_META[key].name]))
	const hasPlan = phases.some((phase) => /PLANNING/i.test(phase)) || expected.length > 0 || specialistsStarted
	const hasSpecialists = expected.length > 0 || specialistsStarted || phases.some((phase) => /SPECIALIST|SUBAGENT|RE-RUN/i.test(phase))
	const hasCrosscheck = phases.some((phase) => /CROSS-CHECK/i.test(phase)) || Boolean(entry.pending) || Boolean(entry.verdict)
	const hasVerdict = Boolean(entry.verdict)
	const pending = Boolean(entry.pending)
	const failed = events.some((event) => event.kind === "agent.failed" || event.kind === "error")

	const stateFor = (id: RunStageId): StageState => {
		switch (id) {
			case "intake":
				return events.length > 0 ? "done" : "active"
			case "plan":
				if (hasSpecialists || hasCrosscheck || hasVerdict) return "done"
				return hasPlan ? "active" : "pending"
			case "specialists":
				if (hasCrosscheck || hasVerdict) return "done"
				return hasSpecialists ? "active" : "pending"
			case "crosscheck":
				if (hasVerdict) return "done"
				if (pending) return "done"
				return hasCrosscheck ? "active" : "pending"
			case "verdict":
				if (hasVerdict) return "done"
				if (pending) return "blocked"
				return hasCrosscheck ? "active" : "pending"
		}
	}

	const doneCount = expected.filter((role) => {
		const key = ROLE_TO_KEY[role]
		return key ? entry.agents[AGENT_META[key].name]?.status === "done" : false
	}).length

	return STAGE_META.map((stage) => {
		let state = stateFor(stage.id)
		if (failed && state === "active") state = "blocked"
		let detail = ""
		switch (stage.id) {
			case "intake":
				detail = events.length > 0 ? `${events.length} trace events captured` : "Waiting for the first trace event"
				break
			case "plan":
				detail = expected.length > 0 ? `${expected.length} specialist${expected.length === 1 ? "" : "s"} selected` : "Lead agent reading the case"
				break
			case "specialists":
				detail = expected.length > 0 ? `${doneCount}/${expected.length} specialists returned` : "Specialists are on standby"
				break
			case "crosscheck":
				detail = pending ? "Paused for authorization" : hasCrosscheck ? "Reconciling the cent proof" : "Waiting for specialist results"
				break
			case "verdict":
				detail = entry.verdict
					? verdictStatusLabel(entry.verdict.status)
					: pending
						? "Awaiting human authorization"
						: hasCrosscheck
							? "Finalizing the ledger entry"
							: "Not started"
				break
		}
		return { ...stage, state, detail }
	})
}

function statusLabel(status: AgentDisplayStatus): string {
	switch (status) {
		case "running":
			return "Running"
		case "done":
			return "Complete"
		case "queued":
			return "Queued"
		case "paused":
			return "Paused"
		case "failed":
			return "Failed"
		default:
			return "Standby"
	}
}

function cleanMarkdownPreview(value: string, max = 360): string {
	const clean = value.replace(/\s+/g, " ").trim()
	if (clean.length <= max) return clean
	const slice = clean.slice(0, max)
	const lastSpace = slice.lastIndexOf(" ")
	return `${(lastSpace > 40 ? slice.slice(0, lastSpace) : slice).trimEnd()}…`
}

function latestEventFor(events: TrajectoryEvent[], name: string): TrajectoryEvent | undefined {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		if (events[index]?.agentName === name) return events[index]
	}
	return undefined
}

function latestToolSummary(agent: CaseStreamEntry["agents"][string] | undefined): string | undefined {
	if (!agent) return undefined
	const tools = Object.values(agent.tools)
	const completed = tools.filter((tool) => tool.status !== "running")
	const latest = completed[completed.length - 1]
	if (!latest) return undefined
	return toolResultSummary(latest.toolName, latest.resultJson, latest.status)
}

export function deriveAgentCards(entry: CaseStreamEntry | null, now: number): AgentCardModel[] {
	if (!entry) return []
	const runEvents = latestRunEvents(entry.events)
	const runFailed = runEvents.some((event) => event.kind === "agent.failed" || event.kind === "error")
	const runPausedCheckpoint = Boolean(entry.pauseCheckpoint)
	const runCompleted = Boolean(entry.verdict)
	const terminalAt = latestRunTerminalAt(entry, runEvents)
	const expected = new Set(entry.expectedRoles)
	return AGENT_ORDER.map((key) => {
		const meta = AGENT_META[key]
		const agent = entry.agents[meta.name]
		const latest = latestEventFor(runEvents, meta.name)
		const isLead = key === "auditor"
		const isExpected = isLead || expected.has(key)
		const tools = agent ? Object.values(agent.tools) : []
		const doneToolCount = tools.filter((tool) => tool.status !== "running").length
		let status: AgentDisplayStatus = "standby"

		if (latest?.kind === "agent.failed" || agent?.status === "failed") status = "failed"
		else if (latest?.kind === "agent.completed" || agent?.status === "done") status = "done"
		else if (agent?.status === "paused") status = "paused"
		else if (latest?.kind === "agent.started" || latest?.kind === "agent.thinking" || agent?.status === "running") status = "running"
		else if (latest?.kind === "agent.queued" || agent?.status === "queued") status = "queued"
		else if (isExpected) status = "queued"

		if (runFailed && (status === "running" || status === "queued" || status === "paused")) {
			status = "failed"
		} else if (runPausedCheckpoint && (status === "running" || status === "queued")) {
			status = "paused"
		} else if (runCompleted && (status === "running" || status === "queued")) {
			status = agent?.finishedAt ? "done" : "standby"
		}

		const finishedAt = agent?.finishedAt ?? ((status === "failed" || status === "done" || (status === "paused" && runPausedCheckpoint)) ? terminalAt : undefined)
		const elapsed =
			finishedAt && agent?.startedAt
				? formatDuration(Math.max(0, finishedAt - agent.startedAt))
				: status === "running" && agent?.startedAt
					? formatDuration(Math.max(0, (terminalAt ?? now) - agent.startedAt))
					: agent?.elapsed || undefined

		let activity = ""
		if (status === "failed") activity = agent?.error || latest?.text || "Stopped when the audit run failed."
		else if (status === "done") activity = cleanMarkdownPreview(agent?.finalText || latestToolSummary(agent) || "Findings returned to the lead auditor.", 360)
		else if (status === "paused") {
			activity = entry.pauseCheckpoint
				? `Paused at checkpoint ${entry.pauseCheckpoint.checkpointId} waiting for model recovery.`
				: "Paused at the human authorization gate."
		}
		else if (status === "running") {
			activity =
				latest?.kind === "tool.started" || latest?.kind === "tool.completed"
					? toolResultSummary(latest.toolName ?? "tool", latest.resultJson, latest.status)
					: cleanMarkdownPreview(agent?.streamText || "Thinking through the evidence…", 360)
		} else if (status === "queued") activity = "Waiting for the lead agent to delegate this role."
		else activity = "Not required for this corridor."

		const narration = status === "running" ? cleanMarkdownPreview(agent?.streamText ?? "", 260) : ""
		const progress = status === "done" || status === "failed" ? 100 : status === "running" ? 58 : status === "queued" ? 12 : status === "paused" ? 72 : 0

		return {
			key,
			name: meta.name,
			label: meta.label,
			short: meta.short,
			role: meta.role,
			status,
			statusLabel: statusLabel(status),
			toolCount: tools.length,
			doneToolCount,
			elapsed,
			activity,
			narration,
			isLead,
			isExpected,
			progress,
			failureSource: agent?.failureSource ?? (status === "failed" && !latest?.failureSource ? "halted" : undefined),
			lastAt: latest?.timestamp,
		}
	})
}

function parseJson(value?: string): unknown {
	if (!value) return undefined
	try {
		return JSON.parse(value)
	} catch {
		return value
	}
}

export function toolResultSummary(toolName: string, resultJson?: string, status?: string): string {
	if (status === "running") return "Executing…"
	const parsed = parseJson(resultJson)
	if (parsed && typeof parsed === "object") {
		const value = parsed as Record<string, unknown>
		if (typeof value.summary === "string" && value.summary.trim()) return value.summary.trim()
		if (typeof value.error === "string" && value.error.trim()) return value.error.trim()
		if (value.delegated === true && Array.isArray(value.hiredRoles)) {
			const labels = value.hiredRoles
				.map((role) => (typeof role === "string" ? AGENT_META[ROLE_TO_KEY[role]]?.label ?? role : String(role)))
				.join(", ")
			return `Hired ${labels}`
		}
		if (typeof value.ibanValid === "boolean" && typeof value.bicValid === "boolean") {
			return value.ibanValid && value.bicValid ? "IBAN and BIC checks are valid." : "Banking identifier check raised a flag."
		}
	}
	if (typeof parsed === "string" && parsed.trim()) return parsed.trim()
	if (status === "error" || status === "failed") return `${friendlyTool(toolName)} failed.`
	return "Completed without a narrative summary."
}

function toneForStatus(status?: string): Tone {
	if (status === "error" || status === "failed" || status === "bad") return "bad"
	if (status === "warn" || status === "paused") return "warn"
	if (status === "ok" || status === "done") return "ok"
	return "info"
}

function overlapsText(event: TrajectoryEvent): string {
	const overlaps = event.payload?.overlaps
	if (!Array.isArray(overlaps)) return event.text ?? "Cross-check signal recorded."
	return overlaps
		.map((item) => {
			if (!item || typeof item !== "object") return ""
			const value = item as { left?: unknown; right?: unknown; relation?: unknown }
			return `${String(value.left ?? "")} ${value.relation === "contradicts" ? "≠" : "="} ${String(value.right ?? "")}`
		})
		.filter(Boolean)
		.join(" · ")
}

function overlapsTone(event: TrajectoryEvent): Tone {
	const overlaps = event.payload?.overlaps
	if (!Array.isArray(overlaps)) return "warn"
	if (overlaps.some((item) => item && typeof item === "object" && (item as { tone?: unknown }).tone === "bad")) return "bad"
	if (overlaps.some((item) => item && typeof item === "object" && (item as { tone?: unknown }).tone === "warn")) return "warn"
	return "ok"
}

function verdictTone(verdict?: AuditVerdict | null): Tone {
	if (!verdict) return "neutral"
	if (verdict.status === "CLEAN" || verdict.status === "ORPHAN_MATCHED") return "ok"
	if (verdict.status === "VARIANCE_WITHIN_THRESHOLD" || verdict.status === "EVIDENCE_INCOMPLETE") return "warn"
	return "bad"
}

export function deriveTimeline(entry: CaseStreamEntry | null): TimelineItem[] {
	if (!entry) return []
	const items: TimelineItem[] = []
	const tools = new Map<string, Extract<TimelineItem, { kind: "tool" }>>()
	const completedMessages = new Set<string>()
	let lastPhase = ""

	for (const event of latestRunEvents(entry.events)) {
		const agent = agentKeyFromName(event.agentName)
		switch (event.kind) {
			case "phase.changed": {
				const label = formatPhase(event.phase)
				const detail = phaseDetail(event)
				const key = `${label}:${detail ?? ""}`
				if (key === lastPhase) break
				lastPhase = key
				items.push({
					kind: "phase",
					id: event.id,
					at: event.timestamp,
					label,
					detail,
					stage: stageForPhase(event.phase),
				})
				break
			}
			case "case.queued":
				items.push({
					kind: "message",
					id: event.id,
					at: event.timestamp,
					agent: "auditor",
					title: "Case accepted",
					text: event.text || "The case entered the audit queue and is waiting for the lead agent.",
					tone: "info",
					tag: "QUEUE",
					sourceKind: event.kind,
				})
				break
			case "case.paused": {
				const cp = event.payload?.checkpoint as { checkpointId?: string; reason?: string } | undefined
				items.push({
					kind: "message",
					id: event.id,
					at: event.timestamp,
					agent: agent ?? "auditor",
					title: cp?.reason === "provider_config" ? "Paused · Provider setup needed" : "Paused on rate limit · Checkpoint saved",
					text: event.text || "Saved specialist checkpoint while waiting for model availability.",
					tone: "warn",
					tag: cp?.checkpointId || "CHECKPOINT",
					sourceKind: event.kind,
				})
				break
			}
			case "case.resumed":
				items.push({
					kind: "message",
					id: event.id,
					at: event.timestamp,
					agent: "auditor",
					title: "Resuming from checkpoint",
					text: event.text || "Resuming remaining audit stages from saved checkpoint.",
					tone: "info",
					tag: "RESUME",
					sourceKind: event.kind,
				})
				break
			case "agent.queued":
				break
			case "agent.started": {
				const key = agent ?? "auditor"
				items.push({
					kind: "message",
					id: event.id,
					at: event.timestamp,
					agent: key,
					title: `${AGENT_META[key].label} started`,
					text: AGENT_META[key].startLine,
					tone: "neutral",
					tag: "START",
					sourceKind: event.kind,
				})
				break
			}
			case "agent.completed": {
				const key = agent ?? "auditor"
				const text = event.text || "Findings returned to the lead auditor."
				const dedupe = `${key}:${text}`
				if (completedMessages.has(dedupe)) break
				completedMessages.add(dedupe)
				items.push({
					kind: "message",
					id: event.id,
					at: event.timestamp,
					agent: key,
					title: `${AGENT_META[key].label} complete`,
					text,
					tone: event.status === "error" ? "bad" : "ok",
					tag: "RESULT",
					sourceKind: event.kind,
				})
				break
			}
			case "agent.failed": {
				const key = agent ?? "auditor"
				items.push({
					kind: "message",
					id: event.id,
					at: event.timestamp,
					agent: key,
					title: `${AGENT_META[key].label} failed`,
					text: event.text || "The agent stopped before returning a result.",
					tone: "bad",
					tag: (event.failureSource ?? "agent").toUpperCase(),
					sourceKind: event.kind,
				})
				break
			}
			case "tool.started":
			case "tool.completed": {
				const key = agent ?? "auditor"
				const callId = event.callId || event.id
				const mapKey = `${event.runId ?? "run"}:${callId}`
				const existing = tools.get(mapKey)
				const toolName = event.toolName || existing?.toolName || "tool"
				const status = event.kind === "tool.completed" ? event.status || "ok" : "running"
				const resultJson = event.resultJson || existing?.resultJson
				const summary = toolResultSummary(toolName, resultJson, status)
				const next: Extract<TimelineItem, { kind: "tool" }> = {
					kind: "tool",
					id: event.id,
					at: existing?.at ?? event.timestamp,
					agent: key,
					callId,
					toolName,
					label: friendlyTool(toolName),
					status,
					tone: toneForStatus(status),
					durationMs: event.durationMs ?? existing?.durationMs,
					summary,
					argsJson: event.argsJson || existing?.argsJson,
					resultJson,
				}
				if (existing) {
					const index = items.indexOf(existing)
					if (index >= 0) items[index] = next
					tools.set(mapKey, next)
				} else {
					items.push(next)
					tools.set(mapKey, next)
				}
				break
			}
			case "overlap.updated":
				items.push({
					kind: "message",
					id: event.id,
					at: event.timestamp,
					agent: "auditor",
					title: "Cross-check signal",
					text: overlapsText(event),
					tone: overlapsTone(event),
					tag: "CROSS-CHECK",
					sourceKind: event.kind,
				})
				break
			case "breakpoint.paused":
				items.push({
					kind: "message",
					id: event.id,
					at: event.timestamp,
					agent: "auditor",
					title: "Human authorization required",
					text: event.text || "The settlement gate paused finalization for operator review.",
					tone: "warn",
					tag: "GATE",
					sourceKind: event.kind,
				})
				break
			case "breakpoint.resolved":
				items.push({
					kind: "message",
					id: event.id,
					at: event.timestamp,
					agent: "auditor",
					title: "Operator decision recorded",
					text: event.text || "The case resumed after human review.",
					tone: "ok",
					tag: "GATE",
					sourceKind: event.kind,
				})
				break
			case "ledger.entry":
				items.push({
					kind: "message",
					id: event.id,
					at: event.timestamp,
					agent: "auditor",
					title: "Ledger entry",
					text: event.text || "An audit ledger entry was written.",
					tone: toneForStatus(event.status),
					tag: "LEDGER",
					sourceKind: event.kind,
				})
				break
			case "audit.verdict": {
				const verdict = event.payload?.verdict as AuditVerdict | undefined
				const headline = verdict?.plainEnglishSummary
					?.split(/\r?\n/)
					.map((line) => line.replace(/^#+\s*/, "").trim())
					.find((line) => Boolean(line) && !/^(finding|key audit breakdown|evidence & data trust)$/i.test(line))
				items.push({
					kind: "message",
					id: event.id,
					at: event.timestamp,
					agent: "auditor",
					title: "Verdict issued",
					text: event.text || headline || "The audit verdict was written to the ledger.",
					tone: verdictTone(verdict),
					tag: verdict ? verdictStatusLabel(verdict.status) : "VERDICT",
					sourceKind: event.kind,
				})
				break
			}
			case "error":
				items.push({
					kind: "message",
					id: event.id,
					at: event.timestamp,
					agent: "auditor",
					title: "Run error",
					text: event.text || "The run stopped unexpectedly.",
					tone: "bad",
					tag: "ERROR",
					sourceKind: event.kind,
				})
				break
			default:
				break
		}
	}

	return items
}

export function deriveMoney(entry: CaseStreamEntry | null): RunMoney {
	if (!entry) return { currency: "USD", hasAny: false }
	const verdict = entry.verdict
	if (verdict) {
		return {
			currency: verdict.numbers.settledCurrency,
			invoicedMinor: verdict.numbers.invoicedMinor,
			invoicedCurrency: verdict.numbers.invoicedCurrency,
			settledMinor: verdict.numbers.settledMinor,
			settledCurrency: verdict.numbers.settledCurrency,
			fxSpreadMinor: verdict.numbers.fxSpreadLossMinor,
			fxSpreadBps: verdict.numbers.fxSpreadBps,
			recoverableMinor: verdict.numbers.recoverableFeeMinor,
			varianceMinor: verdict.numbers.unexplainedVarianceMinor,
			hasAny: true,
		}
	}

	const invoicedMinor = entry.invoiced?.amountMinor ?? entry.terms?.expectedGrossMinor
	const invoicedCurrency = entry.invoiced?.currency ?? entry.terms?.expectedCurrency
	const settledMinor = entry.settled?.amountMinor
	const settledCurrency = entry.settled?.currency
	const fxSpreadMinor = entry.fx?.fxSpreadLossMinor
	const fxSpreadBps = entry.fx?.fxSpreadBps
	const recoverableMinor =
		entry.terms && entry.wire
			? computeRecoverableOurViolationMinor({
					contractedBearer: entry.terms.contractedChargeBearer,
					wireBearer: undefined,
					normalizedReceiverChargesMinor: entry.wire.normalizedReceiverFeesMinor,
					normalizedRepairFeeMinor: entry.wire.normalizedRepairFeeMinor,
				})
			: undefined
	const varianceMinor =
		entry.fx && entry.wire && settledMinor !== undefined
			? computeCentProofVarianceMinor({
					midMarketExpectedMinor: entry.fx.midMarketExpectedMinor,
					fxSpreadLossMinor: entry.fx.fxSpreadLossMinor,
					deductedFeesMinor: entry.wire.normalizedTotalDeductedFeesMinor,
					withholdingTaxMinor: entry.terms?.withholdingTaxMinor ?? 0,
					netSettledMinor: settledMinor,
				})
			: undefined

	return {
		currency: settledCurrency ?? invoicedCurrency ?? "USD",
		invoicedMinor,
		invoicedCurrency,
		settledMinor,
		settledCurrency,
		fxSpreadMinor,
		fxSpreadBps,
		recoverableMinor,
		varianceMinor,
		hasAny:
			invoicedMinor !== undefined ||
			settledMinor !== undefined ||
			fxSpreadMinor !== undefined ||
			recoverableMinor !== undefined ||
			varianceMinor !== undefined,
	}
}

export function moneyLabel(minor: number | undefined, currency: string | undefined, fallback = "—"): string {
	if (minor === undefined || !currency) return fallback
	return fmtClientMoney(minor, currency)
}

export interface VerdictBriefRow {
	label: string
	value: string
	tone?: Tone
}

export interface VerdictBrief {
	headline: string
	rows: VerdictBriefRow[]
	checksSummary: string
	citationsSummary: string
}

export function deriveVerdictBrief(verdict: AuditVerdict): VerdictBrief {
	const numbers = verdict.numbers
	const ccy = numbers.settledCurrency || "USD"
	const raw = verdict.plainEnglishSummary.trim()
	let headline = raw

	const findingMatch = raw.match(/###\s*Finding\s*\r?\n+([\s\S]*?)(?:\r?\n###|\s*$)/i)
	if (findingMatch?.[1]?.trim()) {
		headline = findingMatch[1].trim()
	} else {
		const cleaned = raw
			.replace(/^Audit of [A-Z0-9-]+ \([^)]+\)\.\s*/i, "")
			.replace(/\s*Data trust:.*$/i, "")
			.replace(/\s*Settlement replay shows.*$/i, "")
			.replace(/\s*Citations:.*$/i, "")
			.trim()
		headline = cleaned || raw
	}

	const sameCurrency = numbers.invoicedCurrency.toUpperCase() === ccy.toUpperCase() && numbers.fxSpreadLossMinor === 0 && numbers.fxSpreadBps === 0
	const feesTotal = numbers.liftingAndRepairFeesMinor + numbers.platformFeeMinor
	const rows: VerdictBriefRow[] = [
		{
			label: "Obligation",
			value: `${verdict.invoiceId} · ${moneyLabel(numbers.invoicedMinor, numbers.invoicedCurrency)}`,
		},
		{
			label: "Settled cash",
			value: `${verdict.wireId} · ${moneyLabel(numbers.settledMinor, ccy)}`,
		},
		{
			label: "FX & corridor",
			value: sameCurrency
				? `Same-currency parity (${ccy})`
				: `${moneyLabel(numbers.fxSpreadLossMinor, ccy)} (${numbers.fxSpreadBps.toFixed(1)} bps vs ECB)`,
			tone: numbers.fxSpreadBps >= 150 ? "warn" : undefined,
		},
		{
			label: "Deducted fees",
			value: `Lifting/Repair ${moneyLabel(numbers.liftingAndRepairFeesMinor, ccy)} · Platform ${moneyLabel(numbers.platformFeeMinor, ccy)}`,
			tone: feesTotal > 0 && numbers.recoverableFeeMinor > 0 ? "warn" : undefined,
		},
		{
			label: "Withholding tax",
			value: moneyLabel(numbers.withholdingTaxMinor, ccy),
		},
		{
			label: "Recoverable flag",
			value: moneyLabel(numbers.recoverableFeeMinor, ccy),
			tone: numbers.recoverableFeeMinor > 0 ? "bad" : "ok",
		},
		{
			label: "Measured variance",
			value: moneyLabel(numbers.unexplainedVarianceMinor, ccy),
			tone: numbers.unexplainedVarianceMinor !== 0 ? "warn" : "ok",
		},
		{
			label: "Corridor replay",
			value: `${moneyLabel(verdict.replay.actualNetMinor, ccy)} net vs ${moneyLabel(verdict.replay.optimalTransparentNetMinor, ccy)} optimal (Δ ${moneyLabel(verdict.replay.totalLeakMinor, ccy)})`,
		},
	]

	const evaluated = verdict.dataTrust?.evaluatedChecks?.length
		? verdict.dataTrust.evaluatedChecks.join(", ")
		: "terms, wire"
	const skipped = verdict.dataTrust?.skippedChecks?.length
		? ` · Skipped: ${verdict.dataTrust.skippedChecks.join(", ")}`
		: ""

	return {
		headline,
		rows,
		checksSummary: `${evaluated}${skipped}`,
		citationsSummary: `${verdict.sourceRefs.length} SourceRef entries linked · Based on supplied records & ECB reference rates only (not independent bank confirmation).`,
	}
}

export function deriveOverview(entry: CaseStreamEntry | null, cards: AgentCardModel[], now: number): RunOverview {
	if (!entry) {
		return {
			statusLabel: "Idle",
			statusTone: "neutral",
			phaseLabel: "No active run",
			elapsed: "00:00",
			activeCount: 0,
			doneCount: 0,
			expectedCount: 0,
			eventCount: 0,
		}
	}
	const runEvents = latestRunEvents(entry.events)
	const lastPhase = [...runEvents].reverse().find((event) => event.kind === "phase.changed")?.phase
	const failed = runEvents.some((event) => event.kind === "agent.failed" || event.kind === "error")
	const pausedCheckpoint = Boolean(entry.pauseCheckpoint)
	const running = !failed && !pausedCheckpoint && !entry.verdict && cards.some((card) => card.status === "running" || card.status === "queued")
	const activeCount = cards.filter((card) => card.status === "running").length
	const doneCount = cards.filter((card) => card.status === "done").length
	const expectedCount = cards.filter((card) => card.isExpected).length
	const terminalAt = latestRunTerminalAt(entry, runEvents)
	const endMs = terminalAt ?? (running || Boolean(entry.pending) ? now : eventTimestampMs(runEvents[runEvents.length - 1]) ?? entry.startedAt)
	const elapsedMs = Math.max(0, endMs - entry.startedAt)
	const statusLabel = entry.verdict
		? verdictStatusLabel(entry.verdict.status)
		: entry.pending
			? "Human gate"
			: pausedCheckpoint
				? "Paused · Checkpoint"
				: failed
					? "Run failed"
					: running
						? "Live"
						: entry.events.length > 0
							? "Finishing"
							: "Queued"
	const statusTone: Tone = entry.verdict
		? verdictTone(entry.verdict)
		: entry.pending || pausedCheckpoint
			? "warn"
			: failed
				? "bad"
				: running
					? "info"
					: "neutral"
	return {
		statusLabel,
		statusTone,
		phaseLabel: formatPhase(lastPhase) || "Run update",
		elapsed: formatDuration(elapsedMs),
		activeCount,
		doneCount,
		expectedCount,
		eventCount: entry.events.length,
	}
}

export function riskLabel(entry: CaseStreamEntry | null): string {
	if (!entry?.pending) return ""
	return entry.pending.riskLabel || "Operator review"
}
