import { randomUUID } from "node:crypto"
import { defineRuntime, RuntimeState, SemanticEvent } from "@mozaik-ai/core"
import type {
	AnomalyAssessment,
	AuditVerdict,
	CasePauseCheckpoint,
	FxAssessment,
	FxRateRecord,
	InvoiceInput,
	PauseReason,
	PendingBreakpointDecision,
	SettlementCase,
	TermsAssessment,
	TrajectoryEvent,
	WireAssessment,
	WireOrBankInput,
} from "../core/types"
import { ProviderPauseError } from "../core/llm/providers"
import { getAgentExecutionContext } from "./trajectory-context"

export interface BreakpointDecision {
	decision: "approve" | "reject" | "stop"
	reason?: string
}

export class CorridorState extends RuntimeState {
	public batchId = "CORRIDOR-LIVE-BATCH"
	public rawInvoices: InvoiceInput[] = []
	public rawWires: WireOrBankInput[] = []
	public fxCache = new Map<string, FxRateRecord>()
	public casesById = new Map<string, SettlementCase>()

	// Parallel specialist synchronization (plugs seamlessly into AuditorAgent reactive barrier)
	public expectedRolesByCaseId = new Map<string, Set<string>>()
	public findingsByRole = new Map<string, Set<string>>()
	public failedRolesByCaseId = new Map<string, Map<string, string>>()
	public rerunHistoryByCaseRole = new Map<string, string[]>()

	// Isolated per-role slots preventing race conditions across concurrent agents
	public termsByCaseId = new Map<string, TermsAssessment>()
	public fxByCaseId = new Map<string, FxAssessment>()
	public wireByCaseId = new Map<string, WireAssessment>()
	public anomalyByCaseId = new Map<string, AnomalyAssessment>()
	public auditByCaseId = new Map<string, AuditVerdict>()

	// Interruptible harness state
	public breakpointMode: "risk_only" | "step_tool" = "risk_only"
	public autoApproveBreakpoints = false
	public abortedCases = new Set<string>()
	public caseStageById = new Map<string, "planning" | "specialists" | "verification">()
	public pausedCheckpointsByCaseId = new Map<string, CasePauseCheckpoint>()
	public pendingApprovals = new Map<
		string,
		PendingBreakpointDecision & { resolve: (decision: BreakpointDecision) => void }
	>()
	public humanOverrideNotesByCaseId = new Map<string, string>()

	// Live SSE stream & chronological case trace + ledger
	public trajectoryByCaseId = new Map<string, TrajectoryEvent[]>()
	public ledgerEvents: Array<{ timestamp: string; caseId: string; summary: string; tone: "ok" | "warn" | "bad" }> = []
	public queueStats = { waiting: 0, active: 0, done: 0, failed: 0 }
	public subscribers = new Set<(evt: TrajectoryEvent) => void>()

	// The joined Mozaik participant id for AuditorAgent. Semantic events must be
	// published by a participant that actually exists in the runtime.
	public auditorAgentId: string | null = null
	private readonly currentRunByCaseId = new Map<string, string>()
	private readonly currentToolCallByAgent = new Map<string, string>()
	private caseRunErrors = new Map<string, Error>()
	private trajectoryPersister?: (event: TrajectoryEvent) => TrajectoryEvent

	private caseWaiters = new Map<string, Array<{ resolve: (verdict: AuditVerdict) => void; reject: (error: Error) => void }>>()

	setTrajectoryPersister(persister: (event: TrajectoryEvent) => TrajectoryEvent): void {
		this.trajectoryPersister = persister
	}

	beginCaseRun(caseId: string, runId: string): void {
		this.currentRunByCaseId.set(caseId, runId)
		this.caseRunErrors.delete(caseId)
		this.pausedCheckpointsByCaseId.delete(caseId)
		this.failedRolesByCaseId.set(caseId, new Map())
		this.trajectoryByCaseId.set(caseId, [])
		this.caseStageById.set(caseId, "planning")
	}

	pauseCaseRun(params: {
		caseId: string
		runId: string | undefined
		reason: PauseReason
		message: string
		retryAfterMs?: number
		agentName?: string
	}): CasePauseCheckpoint | null {
		if (!this.isCurrentRun(params.caseId, params.runId) || this.caseRunErrors.has(params.caseId)) return null
		const retryAfterMs = params.reason === "rate_limit" ? Math.max(30_000, params.retryAfterMs ?? 30_000) : 0
		const pausedAt = new Date().toISOString()
		const nextProbeAt = new Date(Date.now() + retryAfterMs).toISOString()
		const delegatedRoles = [...(this.expectedRolesByCaseId.get(params.caseId) ?? [])] as Array<"terms" | "fx" | "wire" | "anomaly">
		const completedRoles = [...(this.findingsByRole.get(params.caseId) ?? [])] as Array<"terms" | "fx" | "wire" | "anomaly">
		const checkpointId = `CHK-${params.caseId}-${randomUUID().slice(0, 6).toUpperCase()}`
		const checkpoint: CasePauseCheckpoint = {
			checkpointId,
			reason: params.reason,
			message: params.message,
			delegatedRoles,
			completedRoles,
			nextProbeAt,
			probeAttempts: 0,
			pausedAt,
		}
		const pauseError = new ProviderPauseError(params.reason, params.message, retryAfterMs, checkpointId)
		this.caseRunErrors.set(params.caseId, pauseError)
		this.pausedCheckpointsByCaseId.set(params.caseId, checkpoint)
		this.emitTrajectory({
			caseId: params.caseId,
			kind: "case.paused",
			status: "paused",
			agentName: params.agentName,
			runId: params.runId,
			text: params.message,
			payload: { checkpoint },
		})
		const waiters = this.caseWaiters.get(params.caseId)
		if (waiters) {
			this.caseWaiters.delete(params.caseId)
			for (const waiter of waiters) waiter.reject(pauseError)
		}
		return checkpoint
	}

	isCurrentRun(caseId: string, runId?: string): boolean {
		return !this.caseRunErrors.has(caseId) && (!runId || this.currentRunByCaseId.get(caseId) === runId)
	}

	setActiveToolCall(agentName: string, callId: string): void {
		this.currentToolCallByAgent.set(agentName, callId)
	}

	clearActiveToolCall(agentName: string, callId: string): void {
		if (this.currentToolCallByAgent.get(agentName) === callId) this.currentToolCallByAgent.delete(agentName)
	}

	getActiveToolCall(agentName: string): string | undefined {
		return this.currentToolCallByAgent.get(agentName)
	}

	/** Publish a semantic event as the joined AuditorAgent participant. */
	publishAsAuditor(type: string, payload: Record<string, unknown>): void {
		if (!this.auditorAgentId) {
			throw new Error("AuditorAgent has not joined the runtime; cannot publish an auditor event.")
		}
		publishCorridorEvent(type, this.auditorAgentId, payload)
	}

	emitTrajectory(partial: Omit<TrajectoryEvent, "id" | "timestamp">): TrajectoryEvent {
		const context = getAgentExecutionContext()
		const unsaved: TrajectoryEvent = {
			...partial,
			id: randomUUID(),
			timestamp: new Date().toISOString(),
			runId: partial.runId || context?.runId || this.currentRunByCaseId.get(partial.caseId),
			parentCallId: partial.parentCallId || context?.parentCallId,
			role: partial.role || context?.role,
		}
		const evt = this.trajectoryPersister ? this.trajectoryPersister(unsaved) : unsaved
		const list = this.trajectoryByCaseId.get(evt.caseId) ?? []
		list.push(evt)
		this.trajectoryByCaseId.set(evt.caseId, list)

		if (evt.kind === "ledger.entry" && evt.text) {
			this.ledgerEvents.unshift({
				timestamp: evt.timestamp,
				caseId: evt.caseId,
				summary: evt.text,
				tone: evt.status === "bad" ? "bad" : evt.status === "warn" ? "warn" : "ok",
			})
			if (this.ledgerEvents.length > 80) this.ledgerEvents.length = 80
		}

		for (const sub of this.subscribers) {
			try {
				sub(evt)
			} catch {
				// ignore closed stream listener
			}
		}
		return evt
	}

	failCaseRun(caseId: string, runId: string | undefined, failureSource: TrajectoryEvent["failureSource"], message: string, agentName?: string): void {
		if (!this.isCurrentRun(caseId, runId) || this.caseRunErrors.has(caseId)) return
		const error = new Error(message)
		this.caseRunErrors.set(caseId, error)
		if (agentName && agentName !== "AuditorAgent") {
			const failed = this.failedRolesByCaseId.get(caseId) ?? new Map<string, string>()
			failed.set(agentName, message)
			this.failedRolesByCaseId.set(caseId, failed)
		}
		if (agentName && agentName !== "AuditorAgent") {
			const role = agentName === "TermsAgent" ? "terms" : agentName === "FxBenchmarkAgent" ? "fx" : agentName === "WireDetectiveAgent" ? "wire" : agentName === "DuplicateAnomalyAgent" ? "anomaly" : undefined
			if (role) this.findingsByRole.get(caseId)?.delete(role)
		}

		// Halt any other queued/running agents on this run so they never stay stuck at RUNNING in UI/SQLite.
		const runEvents = this.trajectoryByCaseId.get(caseId) ?? []
		const latestKindByAgent = new Map<string, TrajectoryEvent["kind"]>()
		for (const evt of runEvents) {
			if (runId && evt.runId && evt.runId !== runId) continue
			if (!evt.agentName) continue
			if (["agent.queued", "agent.started", "agent.thinking", "agent.completed", "agent.failed", "breakpoint.paused", "breakpoint.resolved"].includes(evt.kind)) {
				latestKindByAgent.set(evt.agentName, evt.kind)
			}
		}
		for (const [activeAgent, latestKind] of latestKindByAgent.entries()) {
			if (activeAgent === agentName) continue
			if (latestKind === "agent.queued" || latestKind === "agent.started" || latestKind === "agent.thinking" || latestKind === "breakpoint.paused" || latestKind === "breakpoint.resolved") {
				this.emitTrajectory({
					caseId,
					kind: "agent.failed",
					status: "failed",
					failureSource: failureSource || "agent",
					agentName: activeAgent,
					text: `Stopped because ${agentName || "the audit run"} failed: ${message}`,
					runId,
				})
			}
		}

		this.emitTrajectory({
			caseId,
			kind: "agent.failed",
			status: "failed",
			failureSource: failureSource || "agent",
			agentName,
			text: message,
			runId,
		})
		const waiters = this.caseWaiters.get(caseId)
		if (waiters) {
			this.caseWaiters.delete(caseId)
			for (const waiter of waiters) waiter.reject(error)
		}
	}

	markRoleComplete(caseId: string, role: "terms" | "fx" | "wire" | "anomaly"): boolean {
		const completed = this.findingsByRole.get(caseId) ?? new Set<string>()
		completed.add(role)
		this.findingsByRole.set(caseId, completed)

		const expected = this.expectedRolesByCaseId.get(caseId)
		if (!expected || expected.size === 0) return false
		for (const reqRole of expected) {
			if (!completed.has(reqRole)) return false
		}
		return true
	}

	registerCase(
		settlementCase: SettlementCase,
		checkpoints?: Partial<Record<"terms" | "fx" | "wire" | "anomaly", unknown>>,
		delegatedRoles?: Array<"terms" | "fx" | "wire" | "anomaly">,
	): void {
		this.casesById.set(settlementCase.caseId, settlementCase)
		if (settlementCase.invoice && !this.rawInvoices.some((i) => i.invoiceId === settlementCase.invoice!.invoiceId)) {
			this.rawInvoices.push(settlementCase.invoice)
		}
		const wires = [settlementCase.wire, ...(settlementCase.candidateWires ?? [])]
		for (const w of wires) {
			if (!this.rawWires.some((existing) => existing.wireId === w.wireId)) {
				this.rawWires.push(w)
			}
		}

		// Reset per-case state cleanly if re-run
		this.termsByCaseId.delete(settlementCase.caseId)
		this.fxByCaseId.delete(settlementCase.caseId)
		this.wireByCaseId.delete(settlementCase.caseId)
		this.anomalyByCaseId.delete(settlementCase.caseId)
		this.auditByCaseId.delete(settlementCase.caseId)
		this.findingsByRole.set(settlementCase.caseId, new Set())
		this.failedRolesByCaseId.set(settlementCase.caseId, new Map())
		this.trajectoryByCaseId.set(settlementCase.caseId, [])
		this.abortedCases.delete(settlementCase.caseId)
		this.humanOverrideNotesByCaseId.delete(settlementCase.caseId)
		for (const r of ["terms", "fx", "wire", "anomaly"]) {
			this.rerunHistoryByCaseRole.delete(`${settlementCase.caseId}:${r}`)
		}

		// Lead LLM (AuditorAgent) dynamically decides which subagents to hire on case.queued.
		this.expectedRolesByCaseId.set(settlementCase.caseId, new Set<string>())
		this.caseStageById.set(settlementCase.caseId, "planning")

		if (checkpoints) {
			const done = this.findingsByRole.get(settlementCase.caseId)!
			const restored = new Set<string>()
			if (checkpoints.terms) {
				this.termsByCaseId.set(settlementCase.caseId, checkpoints.terms as TermsAssessment)
				done.add("terms")
				restored.add("terms")
			}
			if (checkpoints.fx) {
				this.fxByCaseId.set(settlementCase.caseId, checkpoints.fx as FxAssessment)
				done.add("fx")
				restored.add("fx")
			}
			if (checkpoints.wire) {
				this.wireByCaseId.set(settlementCase.caseId, checkpoints.wire as WireAssessment)
				done.add("wire")
				restored.add("wire")
			}
			if (checkpoints.anomaly) {
				this.anomalyByCaseId.set(settlementCase.caseId, checkpoints.anomaly as AnomalyAssessment)
				done.add("anomaly")
				restored.add("anomaly")
			}
			if (delegatedRoles && delegatedRoles.length > 0) {
				this.expectedRolesByCaseId.set(settlementCase.caseId, new Set(delegatedRoles))
			} else if (restored.size > 0) {
				this.expectedRolesByCaseId.set(settlementCase.caseId, restored)
			}
		} else if (delegatedRoles && delegatedRoles.length > 0) {
			this.expectedRolesByCaseId.set(settlementCase.caseId, new Set(delegatedRoles))
		}
	}

	delegateSubagents(
		caseId: string,
		roles: Array<"terms" | "fx" | "wire" | "anomaly">,
	): Array<"terms" | "fx" | "wire" | "anomaly"> {
		const unique = [...new Set(roles)]
		this.expectedRolesByCaseId.set(caseId, new Set<string>(unique))
		return unique
	}

	requestSpecialistRerun(
		caseId: string,
		role: "terms" | "fx" | "wire" | "anomaly",
		feedback = "",
	): { attempt: number; previousFeedbacks: string[] } {
		const key = `${caseId}:${role}`
		const prev = this.rerunHistoryByCaseRole.get(key) ?? []
		const previousFeedbacks = [...prev]
		const nextHistory = [...prev, feedback]
		this.rerunHistoryByCaseRole.set(key, nextHistory)
		if (role === "terms") this.termsByCaseId.delete(caseId)
		else if (role === "fx") this.fxByCaseId.delete(caseId)
		else if (role === "wire") this.wireByCaseId.delete(caseId)
		else if (role === "anomaly") this.anomalyByCaseId.delete(caseId)
		this.findingsByRole.get(caseId)?.delete(role)
		const expected = this.expectedRolesByCaseId.get(caseId) ?? new Set<string>()
		expected.add(role)
		this.expectedRolesByCaseId.set(caseId, expected)
		return { attempt: nextHistory.length, previousFeedbacks }
	}

	resolveCaseWaiters(caseId: string, verdict: AuditVerdict): void {
		const waiters = this.caseWaiters.get(caseId)
		if (!waiters) return
		this.caseWaiters.delete(caseId)
		for (const waiter of waiters) waiter.resolve(verdict)
	}

	waitForCaseVerdict(caseId: string, timeoutMs = 120_000, pauseTimeoutWhile: () => boolean = () => false): Promise<AuditVerdict> {
		const existing = this.auditByCaseId.get(caseId)
		if (existing) return Promise.resolve(existing)
		const priorFailure = this.caseRunErrors.get(caseId)
		if (priorFailure) return Promise.reject(priorFailure)

		return new Promise<AuditVerdict>((resolve, reject) => {
			let activeWaitMs = 0
			let previousTick = Date.now()
			let settled = false
			let timer: ReturnType<typeof setInterval> | undefined
			const waiters = this.caseWaiters.get(caseId) ?? []
			const waiter = {
				resolve: (verdict: AuditVerdict) => {
				if (settled) return
				settled = true
				if (timer) clearInterval(timer)
				resolve(verdict)
				},
				reject: (error: Error) => {
					if (settled) return
					settled = true
					if (timer) clearInterval(timer)
					reject(error)
				},
			}
			waiters.push(waiter)
			this.caseWaiters.set(caseId, waiters)
			const timerId = setInterval(() => {
				const now = Date.now()
				if (!pauseTimeoutWhile()) activeWaitMs += now - previousTick
				previousTick = now
				if (!settled && activeWaitMs >= timeoutMs) {
					settled = true
					clearInterval(timerId)
					const currentWaiters = this.caseWaiters.get(caseId)
					if (currentWaiters) {
					const index = currentWaiters.indexOf(waiter)
						if (index >= 0) currentWaiters.splice(index, 1)
						if (currentWaiters.length === 0) this.caseWaiters.delete(caseId)
					}
					reject(new Error(`Timed out waiting for ${caseId} audit verdict after ${timeoutMs}ms`))
				}
			}, Math.min(1000, Math.max(100, timeoutMs)))
			timer = timerId
			timerId.unref?.()
		})
	}
}

export const {
	initializeRuntime,
	resolveRuntime,
	resolveParticipant,
	join,
	leave,
	sendMessage,
	sendEvent,
	runLoop,
} = defineRuntime<CorridorState>()

export function publishCorridorEvent(type: string, producerId: string, payload: Record<string, unknown>): void {
	sendEvent(SemanticEvent.create(type, producerId, payload), producerId)
}
