import "dotenv/config"
import { randomUUID } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, statSync, watch } from "node:fs"
import { extname, resolve } from "node:path"
import { DEFAULT_WORKSPACE_ID, getCorridorDb } from "../core/db/database"
import { normalizeInboundPayloadToCases } from "../core/ingest/normalize-upload"
import { MAX_MALWARE_SCAN_BYTES, MalwareScanLimitError, scanFileBytes } from "../core/security/malware-scan"
import {
	ACTIVE_MODEL_SLOT,
	DynamicEndpointRouter,
	PROVIDER_DEFAULTS,
	ProviderPauseError,
	resolveInitialProviderConfig,
	type ProviderId,
} from "../core/llm/providers"
import type { AuditVerdict, CasePauseCheckpoint, SettlementCase } from "../core/types"
import { createCorridorAgents } from "./agents/corridor-agents"
import { createTrajectoryObserver } from "./agents/trajectory-observer"
import { CorridorState, initializeRuntime, join, publishCorridorEvent } from "./corridor-runtime"
import { startBackgroundSyncWorker } from "./workers/sync-worker"
import { runWithDurableCaseRetries } from "./workers/durable-case-queue"
import { resolveInvalidatedPendingApprovals } from "./workers/review-approval-expiry"

export interface CorridorOrchestrator {
	state: CorridorState
	router: DynamicEndpointRouter
	observerId: string
	hotFolder: string
	runCase: (settlementCase: SettlementCase) => Promise<AuditVerdict>
	enqueueBatch: (cases: SettlementCase[]) => Promise<AuditVerdict[]>
	resumePausedCase: (caseId: string, trigger?: "auto_pulse" | "manual" | "settings_change") => boolean
	resumeAllPausedCases: (trigger?: "auto_pulse" | "manual" | "settings_change") => number
}

const globalStore = globalThis as typeof globalThis & {
	__corridorOrchestrator?: CorridorOrchestrator
	__corridorInboxWatcherStarted?: boolean
	__corridorCaseQueueWorkerStarted?: boolean
	__corridorRateLimitPulseStarted?: boolean
}

export async function runRateLimitPulseTick(orchestrator: CorridorOrchestrator, db = getCorridorDb()): Promise<boolean> {
	const paused = db.listPausedCases(DEFAULT_WORKSPACE_ID)
	const now = Date.now()
	const due = paused.filter(
		(item) => item.checkpoint?.reason === "rate_limit" && Date.parse(item.checkpoint.nextProbeAt) <= now,
	)
	if (due.length === 0 || orchestrator.state.queueStats.active > 0) return false

	const probe = await orchestrator.router.probeReadiness()
	if (probe.ok) {
		for (const item of due) {
			orchestrator.resumePausedCase(item.settlementCase.caseId, "auto_pulse")
		}
		return true
	}

	for (const item of due) {
		const attempts = item.checkpoint?.probeAttempts ?? 0
		const nextReason = probe.kind === "provider_config" ? "provider_config" : "rate_limit"
		const delayMs =
			nextReason === "rate_limit"
				? Math.min(300_000, Math.max(probe.retryAfterMs ?? 30_000, 30_000 * 2 ** Math.min(4, attempts)))
				: 0
		const nextProbeAt = new Date(Date.now() + delayMs).toISOString()
		const updated = db.bumpPausedCaseProbe({
			caseId: item.settlementCase.caseId,
			reason: nextReason,
			nextProbeAt,
			message: probe.message,
		})
		if (updated) {
			orchestrator.state.pausedCheckpointsByCaseId.set(item.settlementCase.caseId, updated)
			orchestrator.state.emitTrajectory({
				caseId: item.settlementCase.caseId,
				kind: "case.paused",
				status: "paused",
				text: updated.message,
				payload: { checkpoint: updated },
			})
		}
	}
	return false
}

function startRateLimitPulseWorker(orchestrator: CorridorOrchestrator): void {
	if (globalStore.__corridorRateLimitPulseStarted) return
	globalStore.__corridorRateLimitPulseStarted = true
	let polling = false
	const timer = setInterval(() => {
		if (polling) return
		polling = true
		void runRateLimitPulseTick(orchestrator)
			.catch((err) => {
				console.error("[RateLimitPulse] Worker tick failed:", err)
			})
			.finally(() => {
				polling = false
			})
	}, 10_000)
	timer.unref?.()
}

function startCaseQueueWorker(orchestrator: CorridorOrchestrator): void {
	if (globalStore.__corridorCaseQueueWorkerStarted) return
	globalStore.__corridorCaseQueueWorkerStarted = true
	const timer = setInterval(() => {
		try {
			resolveInvalidatedPendingApprovals({ db: getCorridorDb(), pendingApprovals: orchestrator.state.pendingApprovals })
			if (orchestrator.router.getPublicStatus().mode === "unconfigured") {
				orchestrator.state.queueStats.waiting = getCorridorDb().countQueuedCases()
				return
			}
			for (const queuedCase of getCorridorDb().listQueuedCases()) {
				void orchestrator.runCase(queuedCase).catch((err) => {
					console.error(`[CaseQueue] Processing failed for ${queuedCase.caseId}:`, err)
				})
			}
		} catch (err) {
			console.error("[CaseQueue] Worker tick failed:", err)
		}
	}, 1000)
	timer.unref?.()
}

function startHotFolderWatcher(orchestrator: CorridorOrchestrator): void {
	if (globalStore.__corridorInboxWatcherStarted) return
	globalStore.__corridorInboxWatcherStarted = true

	const hotFolder = orchestrator.hotFolder
	if (!existsSync(hotFolder)) mkdirSync(hotFolder, { recursive: true })
	// Track the last processed signature per filename so that re-dropping an
	// updated file with the same name is ingested again, while duplicate watch
	// events for an unchanged file are ignored.
	const seenFiles = new Map<string, string>()
	try {
		const watcher = watch(hotFolder, (_eventType, filename) => {
			if (!filename) return
			const fullPath = resolve(hotFolder, filename)
			let stats
			try {
				stats = statSync(fullPath)
			} catch {
				return
			}
			if (!stats.isFile()) return
			const signature = `${stats.mtimeMs}:${stats.size}`
			if (seenFiles.get(filename) === signature) return
			seenFiles.set(filename, signature)
			setTimeout(() => void (async () => {
				let ingestionId: string | undefined
				try {
					// The file may still be mid-write; a later watch event will
					// schedule another pass with the final signature.
					const current = statSync(fullPath)
					if (`${current.mtimeMs}:${current.size}` !== signature) return
					const ext = extname(filename).toLowerCase()
					if (current.size > MAX_MALWARE_SCAN_BYTES) throw new MalwareScanLimitError()
					const buf = readFileSync(fullPath)
					const malwareScan = await scanFileBytes(buf)
					const isPdf = ext === ".pdf"
					const rec = getCorridorDb().saveRawIngestion({
						sourceChannel: "hot_folder",
						sourceProvider: "inbox_watcher",
						filename,
						format: ext.replace(/^\./, "") || "auto",
						rawContent: isPdf ? buf.toString("base64") : buf.toString("utf8"),
						isBase64: isPdf,
						metadata: { fullPath, malwareScan: malwareScan.status },
					})
					ingestionId = rec.id
					const cases = normalizeInboundPayloadToCases(
						isPdf
							? { filename, base64: buf.toString("base64"), format: "pdf" }
							: { filename, content: buf.toString("utf8"), format: "auto" },
					)
					getCorridorDb().updateRawIngestionOutcome({
						id: rec.id,
						parseStatus: "parsed",
						caseIds: cases.map((c) => c.caseId),
					})
					void orchestrator.enqueueBatch(cases).catch((err) => {
						console.error(`Hot-folder ingestion ${rec.id} failed during audit processing:`, err)
					})
				} catch (error) {
					const message = error instanceof Error ? error.message : "unknown error"
					if (ingestionId) {
						try {
							getCorridorDb().updateRawIngestionOutcome({ id: ingestionId, parseStatus: "failed", parseError: message })
						} catch (recordError) {
							console.error(`Hot-folder ingestion ${ingestionId} could not record its failure:`, recordError)
						}
					}
					console.error(`Hot-folder file ${filename} was not accepted:`, message)
				}
			})(), 250)
		})
		watcher.unref?.()
	} catch {
		// watch optional on restricted filesystems
	}
}

export function initCorridorOrchestrator(options?: { autoApprove?: boolean }): CorridorOrchestrator {
	const existing = globalStore.__corridorOrchestrator
	if (existing) {
		if (options?.autoApprove !== undefined) {
			existing.state.autoApproveBreakpoints = options.autoApprove
		}
		return existing
	}

	const db = getCorridorDb()
	db.requeueInterruptedCases()
	const envConfig = resolveInitialProviderConfig()
	const stored = db.getActiveLlmProviderSettings()
	const activeStored = stored && Object.hasOwn(PROVIDER_DEFAULTS, stored.provider)
		? { ...stored, provider: stored.provider as ProviderId }
		: null
	const initialConfig = activeStored
		? {
				provider: activeStored.provider,
				modelName: activeStored.modelName,
				apiKey: activeStored.apiKey || (envConfig.provider === activeStored.provider ? envConfig.apiKey : undefined),
				baseURL: activeStored.baseURL,
				autoDetectedFromEnv: false,
			}
		: envConfig
	const maxConcurrent = Number(process.env.MAX_CONCURRENT_LLM_CALLS || "3") || 3
	const router = new DynamicEndpointRouter(initialConfig, maxConcurrent)
	if (activeStored?.modelDisplayName) {
		router.updateConfig({ ...initialConfig, modelDisplayName: activeStored.modelDisplayName })
	}
	const state = new CorridorState()
	state.setTrajectoryPersister((event) => db.appendCaseTrajectoryEvent(event))
	state.autoApproveBreakpoints =
		options?.autoApprove ?? process.env.AUTO_APPROVE_BREAKPOINTS === "true"

	const workerId = `local-${randomUUID()}`
	for (const persistedCase of db.listPersistedCases()) {
		state.casesById.set(persistedCase.caseId, persistedCase)
	}
	for (const persistedVerdict of db.listPersistedVerdicts()) {
		state.auditByCaseId.set(persistedVerdict.caseId, persistedVerdict)
	}
	for (const pausedItem of db.listPausedCases()) {
		if (pausedItem.checkpoint) {
			state.pausedCheckpointsByCaseId.set(pausedItem.settlementCase.caseId, pausedItem.checkpoint)
		}
	}

	initializeRuntime({
		state,
		inferenceRunnerConfig: {
			supportedModels: router.createSupportedModelsList(),
			runner: router,
		},
	})

	const agents = createCorridorAgents()
	const observer = createTrajectoryObserver(agents)

	join(observer)
	join(agents.termsAgent)
	join(agents.fxAgent)
	join(agents.wireAgent)
	join(agents.anomalyAgent)
	join(agents.auditorAgent)
	state.auditorAgentId = agents.auditorAgent.getId()

	// Serialize queued cases cleanly so parallel specialists per case run concurrently
	// without colliding on free-tier LLM rate limits.
	let batchChain: Promise<unknown> = Promise.resolve()
	const caseTasks = new Map<string, Promise<AuditVerdict>>()

	const runSingleCase = async (settlementCase: SettlementCase, claimedBy: string): Promise<AuditVerdict> => {
		const checkpoints = db.loadCaseCheckpoints(settlementCase.caseId)
		const savedPlan = db.loadCaseDelegationPlan(settlementCase.caseId)
		state.registerCase(settlementCase, checkpoints, savedPlan ?? undefined)
		const runId = randomUUID()
		state.beginCaseRun(settlementCase.caseId, runId)
		state.queueStats.active += 1

		state.emitTrajectory({
			caseId: settlementCase.caseId,
			kind: "phase.changed",
			phase: "PHASE 1 · SPECIALISTS IN PARALLEL",
			payload: {
				caseInfo: {
					caseId: settlementCase.caseId,
					title: settlementCase.title,
					channelLabel: settlementCase.channelLabel,
					corridor: `${settlementCase.invoice?.expectedAmount.currency ?? settlementCase.wire.instructedAmount?.currency ?? "USD"} → ${settlementCase.wire.settledAmount.currency}`,
					expectedRoles: [...(state.expectedRolesByCaseId.get(settlementCase.caseId) ?? [])],
				},
			},
		})

		state.emitTrajectory({
			caseId: settlementCase.caseId,
			kind: "case.queued",
			text: savedPlan?.length
				? `Audit run ${runId.slice(0, 8)} resumed from saved checkpoint (${Object.keys(checkpoints).length}/${savedPlan.length} specialists complete).`
				: `Audit run ${runId.slice(0, 8)} queued for lead planning. Specialist selection has not happened yet.`,
			status: "queued",
			runId,
		})

		const expected = state.expectedRolesByCaseId.get(settlementCase.caseId)
		const done = state.findingsByRole.get(settlementCase.caseId)
		const allSpecialistsCheckpointed =
			Boolean(expected && expected.size > 0 && done) && [...(expected ?? [])].every((role) => done?.has(role))
		const partialSpecialistsCheckpointed =
			Boolean(savedPlan && savedPlan.length > 0 && done && done.size > 0) && !allSpecialistsCheckpointed
		const names = { terms: "TermsAgent", fx: "FxBenchmarkAgent", wire: "WireDetectiveAgent", anomaly: "DuplicateAnomalyAgent" } as const

		if (allSpecialistsCheckpointed) {
			const roles = [...(expected ?? [])] as Array<"terms" | "fx" | "wire" | "anomaly">
			state.emitTrajectory({ caseId: settlementCase.caseId, kind: "subagents.delegated", agentName: "AuditorAgent", status: "completed", runId, text: "Required specialist evidence restored from saved checkpoints.", payload: { roles, restored: true } })
			for (const role of roles) state.emitTrajectory({ caseId: settlementCase.caseId, kind: "agent.completed", agentName: names[role], role, status: "done", runId, text: "Using persisted specialist assessment from an earlier run.", payload: { restored: true } })
			publishCorridorEvent("specialist.ready", observer.getId(), {
				caseId: settlementCase.caseId,
				runId,
			})
		} else if (partialSpecialistsCheckpointed && savedPlan) {
			state.caseStageById.set(settlementCase.caseId, "specialists")
			state.emitTrajectory({
				caseId: settlementCase.caseId,
				kind: "subagents.delegated",
				phase: `PHASE 1 · ${savedPlan.length} PARALLEL SUBAGENT${savedPlan.length === 1 ? "" : "S"} HIRED`,
				agentName: "AuditorAgent",
				status: "running",
				runId,
				text: `Restored plan [${savedPlan.join(", ")}] from checkpoint; running remaining specialists only.`,
				payload: { roles: savedPlan, restored: true, caseInfo: { caseId: settlementCase.caseId, expectedRoles: savedPlan } },
			})
			for (const role of savedPlan) {
				if (done?.has(role)) {
					state.emitTrajectory({
						caseId: settlementCase.caseId,
						kind: "agent.completed",
						agentName: names[role],
						role,
						status: "done",
						runId,
						text: "Using persisted specialist assessment from an earlier checkpoint.",
						payload: { restored: true },
					})
				}
			}
			state.publishAsAuditor("subagents.delegated", {
				caseId: settlementCase.caseId,
				title: settlementCase.title,
				roles: savedPlan,
				runId,
			})
		} else {
			publishCorridorEvent("case.queued", observer.getId(), {
				caseId: settlementCase.caseId,
				title: settlementCase.title,
				model: ACTIVE_MODEL_SLOT,
				runId,
			})
		}

		try {
			const verdict = await state.waitForCaseVerdict(
				settlementCase.caseId,
				180_000,
				() => state.pendingApprovals.has(settlementCase.caseId),
			)
			getCorridorDb().saveAuditVerdict(verdict, undefined, claimedBy)
			state.queueStats.done += 1
			return verdict
		} catch (err) {
			if (err instanceof ProviderPauseError) {
				throw err
			}
			const msg = err instanceof Error ? err.message : String(err)
			state.failCaseRun(settlementCase.caseId, runId, "barrier", msg, "AuditorAgent")
			state.emitTrajectory({
				caseId: settlementCase.caseId,
				kind: "error",
				runId,
				text: msg,
			})
			throw err
		} finally {
			if (state.queueStats.active > 0) state.queueStats.active -= 1
		}
	}

	const runCase = (settlementCase: SettlementCase): Promise<AuditVerdict> => {
		const active = caseTasks.get(settlementCase.caseId)
		if (active) return active
		const completed = state.auditByCaseId.get(settlementCase.caseId)
		if (completed) return Promise.resolve(completed)
		// Persist before scheduling so accepted local work survives a process restart.
		getCorridorDb().saveCase(settlementCase)
		if (router.getPublicStatus().mode === "unconfigured") {
			state.casesById.set(settlementCase.caseId, settlementCase)
			state.queueStats.waiting = getCorridorDb().countQueuedCases()
			return Promise.reject(new Error("Configure an LLM provider before running queued settlement audits."))
		}
		state.queueStats.waiting += 1
		const task = batchChain.then(() => runWithDurableCaseRetries({
			db: getCorridorDb(),
			caseId: settlementCase.caseId,
			workerId,
			runAttempt: (claimedBy) => runSingleCase(settlementCase, claimedBy),
			shouldRetry: (error) => !(error instanceof Error && error.message.startsWith("Timed out waiting for")),
			onAttemptStart: () => {
				if (state.queueStats.waiting > 0) state.queueStats.waiting -= 1
			},
			onRetryScheduled: () => { state.queueStats.waiting += 1 },
			onPaused: (pauseErr, activeWorkerId) => {
				const checkpoint: CasePauseCheckpoint = state.pausedCheckpointsByCaseId.get(settlementCase.caseId) ?? {
					checkpointId: pauseErr.checkpointId || `CHK-${settlementCase.caseId}-${randomUUID().slice(0, 6).toUpperCase()}`,
					reason: pauseErr.reason,
					message: pauseErr.message,
					delegatedRoles: [...(state.expectedRolesByCaseId.get(settlementCase.caseId) ?? [])] as Array<"terms" | "fx" | "wire" | "anomaly">,
					completedRoles: [...(state.findingsByRole.get(settlementCase.caseId) ?? [])] as Array<"terms" | "fx" | "wire" | "anomaly">,
					nextProbeAt: new Date(Date.now() + pauseErr.retryAfterMs).toISOString(),
					probeAttempts: 0,
					pausedAt: new Date().toISOString(),
				}
				state.pausedCheckpointsByCaseId.set(settlementCase.caseId, checkpoint)
				getCorridorDb().markCasePaused({
					caseId: settlementCase.caseId,
					checkpoint,
					workerId: activeWorkerId,
				})
			},
			onDeadLetter: () => { state.queueStats.failed += 1 },
		}))
		const tracked = task.finally(() => {
			if (caseTasks.get(settlementCase.caseId) === tracked) caseTasks.delete(settlementCase.caseId)
		})
		caseTasks.set(settlementCase.caseId, tracked)
		batchChain = tracked.catch(() => undefined)
		return tracked
	}

	const enqueueBatch = (cases: SettlementCase[]): Promise<AuditVerdict[]> => {
		if (router.getPublicStatus().mode === "unconfigured") {
			const db = getCorridorDb()
			for (const settlementCase of cases) {
				db.saveCase(settlementCase)
				state.casesById.set(settlementCase.caseId, settlementCase)
			}
			state.queueStats.waiting = db.countQueuedCases()
			return Promise.resolve([])
		}
		const promises = cases.map((c) => runCase(c))
		return Promise.all(promises)
	}

	const resumePausedCase = (caseId: string, trigger: "auto_pulse" | "manual" | "settings_change" = "manual"): boolean => {
		const resumed = getCorridorDb().resumePausedCase(caseId, DEFAULT_WORKSPACE_ID, trigger)
		if (!resumed) return false
		state.pausedCheckpointsByCaseId.delete(caseId)
		state.emitTrajectory({
			caseId,
			kind: "case.resumed",
			status: "queued",
			text: `Resuming from checkpoint (${trigger.replace(/_/g, " ")}).`,
		})
		void runCase(resumed).catch((err) => {
			if (!(err instanceof ProviderPauseError)) {
				console.error(`[CaseQueue] Resume failed for ${caseId}:`, err)
			}
		})
		return true
	}

	const resumeAllPausedCases = (trigger: "auto_pulse" | "manual" | "settings_change" = "settings_change"): number => {
		const paused = getCorridorDb().listPausedCases(DEFAULT_WORKSPACE_ID)
		let count = 0
		for (const item of paused) {
			if (resumePausedCase(item.settlementCase.caseId, trigger)) count += 1
		}
		return count
	}

	const hotFolder = process.env.HOT_FOLDER
		? resolve(process.cwd(), process.env.HOT_FOLDER)
		: resolve(process.cwd(), "data/inbox")

	const orchestrator: CorridorOrchestrator = {
		state,
		router,
		observerId: observer.getId(),
		hotFolder,
		runCase,
		enqueueBatch,
		resumePausedCase,
		resumeAllPausedCases,
	}

	globalStore.__corridorOrchestrator = orchestrator
	startHotFolderWatcher(orchestrator)
	startCaseQueueWorker(orchestrator)
	startRateLimitPulseWorker(orchestrator)
	startBackgroundSyncWorker(orchestrator)
	if (router.getPublicStatus().mode === "unconfigured") {
		state.queueStats.waiting = db.countQueuedCases()
	} else {
		for (const queuedCase of db.listQueuedCases()) {
			void runCase(queuedCase).catch((err) => {
				console.error(`Failed to resume queued case ${queuedCase.caseId}:`, err)
			})
		}
	}
	return orchestrator
}
