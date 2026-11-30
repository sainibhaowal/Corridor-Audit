import assert from "node:assert/strict"
import test from "node:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { CorridorDatabase, DEFAULT_WORKSPACE_ID } from "../src/core/db/database"
import { classifyProviderError, ProviderPauseError } from "../src/core/llm/providers"
import type { SettlementCase } from "../src/core/types"
import { CorridorState } from "../src/runtime/corridor-runtime"
import { runWithDurableCaseRetries } from "../src/runtime/workers/durable-case-queue"
import { runRateLimitPulseTick, type CorridorOrchestrator } from "../src/runtime/orchestrator"
import { deriveAgentCards, deriveOverview, deriveTimeline } from "../src/components/live-run-model"
import type { CaseStreamEntry } from "../src/components/corridor-types"

function sampleCase(caseId: string): SettlementCase {
	return {
		caseId,
		title: `Settlement ${caseId}`,
		channelLabel: "Wise Business",
		settlementEvidence: "observed",
		invoice: {
			invoiceId: `INV-${caseId}`,
			vendorOrClient: "Acme GmbH",
			issueDate: "2026-11-20",
			dueDate: "2026-11-30",
			expectedAmount: { amountMinor: 250000, currency: "USD" },
			expectedSettlementCurrency: "EUR",
			contractedChargeBearer: "SHA",
			sourceRefs: [{ sourceType: "invoice", recordId: `INV-${caseId}`, field: "amount", rawExcerpt: "USD 2500" }],
		},
		wire: {
			wireId: `WIRE-${caseId}`,
			format: "bank_csv",
			valueDate: "2026-11-25",
			settledAmount: { amountMinor: 228950, currency: "EUR" },
			senderCharges: [],
			receiverCharges: [],
			sourceRefs: [{ sourceType: "bank_csv", recordId: `WIRE-${caseId}`, field: "credit", rawExcerpt: "EUR 2289.50" }],
		},
		createdAt: "2026-11-25T10:00:00.000Z",
	}
}

test("classifyProviderError distinguishes rate limits, provider config errors, and generic failures", () => {
	const rate = classifyProviderError(new Error("Rate limit reached for gpt-6-luna in org X. Please try again in 12s."))
	assert.equal(rate.kind, "rate_limit")
	assert.ok(rate.retryAfterMs >= 30_000)

	const badKey = classifyProviderError(new Error("401 Incorrect API key provided"))
	assert.equal(badKey.kind, "provider_config")

	const badModel = classifyProviderError(new Error("404 The model `gpt-missing` does not exist"))
	assert.equal(badModel.kind, "provider_config")

	const other = classifyProviderError(new Error("Provider request failed"))
	assert.equal(other.kind, "other")
})

test("rate limit saves CHK checkpoint, preserves completed specialists + delegation plan, and skips dead_letter", async () => {
	const dir = mkdtempSync(join(tmpdir(), "corridor-pause-"))
	const db = new CorridorDatabase(join(dir, "corridor.sqlite"))
	try {
		const settlementCase = sampleCase("PAUSE-001")
		db.saveCase(settlementCase)
		db.saveCaseDelegationPlan({ caseId: settlementCase.caseId, roles: ["terms", "fx", "wire"] })
		db.saveCaseCheckpoint({ caseId: settlementCase.caseId, role: "terms", payload: { caseId: settlementCase.caseId, clauseSummary: "SHA" } })
		db.saveCaseCheckpoint({ caseId: settlementCase.caseId, role: "fx", payload: { caseId: settlementCase.caseId, fxSpreadBps: 42 } })

		const state = new CorridorState()
		const preCheckpoints = db.loadCaseCheckpoints(settlementCase.caseId)
		const prePlan = db.loadCaseDelegationPlan(settlementCase.caseId)
		state.registerCase(settlementCase, preCheckpoints, prePlan ?? undefined)
		state.beginCaseRun(settlementCase.caseId, "run-pause-1")

		const waiter = state.waitForCaseVerdict(settlementCase.caseId, 30_000)
		state.pauseCaseRun({
			caseId: settlementCase.caseId,
			runId: "run-pause-1",
			reason: "rate_limit",
			message: "Rate limit reached for gpt-6-luna",
			retryAfterMs: 45_000,
			agentName: "WireDetectiveAgent",
		})

		await assert.rejects(
			runWithDurableCaseRetries({
				db,
				caseId: settlementCase.caseId,
				runAttempt: () => waiter,
				onPaused: (pauseErr, workerId) => {
					const cp = state.pausedCheckpointsByCaseId.get(settlementCase.caseId)!
					db.markCasePaused({ caseId: settlementCase.caseId, checkpoint: cp, workerId })
					assert.ok(pauseErr.checkpointId?.startsWith("CHK-PAUSE-001-"))
				},
			}),
			ProviderPauseError,
		)

		assert.equal(db.getCaseQueueState(settlementCase.caseId)?.status, "paused_rate_limit")
		assert.equal(db.listDeadLetterCases().length, 0)

		const savedCp = db.loadCasePauseCheckpoint(settlementCase.caseId)
		assert.ok(savedCp)
		assert.equal(savedCp.reason, "rate_limit")
		assert.deepEqual(savedCp.delegatedRoles, ["terms", "fx", "wire"])
		assert.deepEqual(savedCp.completedRoles, ["terms", "fx"])

		// Verify a fresh state restores plan & completed roles cleanly so ONLY 'wire' remains
		const resumedState = new CorridorState()
		resumedState.registerCase(
			settlementCase,
			db.loadCaseCheckpoints(settlementCase.caseId),
			db.loadCaseDelegationPlan(settlementCase.caseId) ?? undefined,
		)
		assert.deepEqual([...(resumedState.expectedRolesByCaseId.get(settlementCase.caseId) ?? [])], ["terms", "fx", "wire"])
		assert.deepEqual([...(resumedState.findingsByRole.get(settlementCase.caseId) ?? [])], ["terms", "fx"])
	} finally {
		db.close()
		rmSync(dir, { recursive: true, force: true })
	}
})

test("background pulse backs off on 429 and auto-resumes paused cases when provider recovers", async () => {
	const dir = mkdtempSync(join(tmpdir(), "corridor-pulse-"))
	const db = new CorridorDatabase(join(dir, "corridor.sqlite"))
	try {
		const settlementCase = sampleCase("PULSE-001")
		db.saveCase(settlementCase)
		const pastIso = new Date(Date.now() - 5_000).toISOString()
		db.markCasePaused({
			caseId: settlementCase.caseId,
			checkpoint: {
				checkpointId: "CHK-PULSE-001-AAA111",
				reason: "rate_limit",
				message: "Rate limit reached",
				delegatedRoles: ["terms", "wire"],
				completedRoles: ["terms"],
				nextProbeAt: pastIso,
				probeAttempts: 0,
				pausedAt: pastIso,
			},
		})

		const state = new CorridorState()
		let probeResult: { ok: boolean; kind?: "rate_limit" | "provider_config"; retryAfterMs?: number; message: string } = {
			ok: false,
			kind: "rate_limit",
			retryAfterMs: 40_000,
			message: "Still rate limited",
		}
		const resumedIds: string[] = []
		const orchestrator = {
			state,
			router: { probeReadiness: async () => probeResult },
			resumePausedCase: (caseId: string, trigger = "auto_pulse") => {
				const c = db.resumePausedCase(caseId, DEFAULT_WORKSPACE_ID, trigger as "auto_pulse")
				if (c) resumedIds.push(caseId)
				return Boolean(c)
			},
		} as unknown as CorridorOrchestrator

		// Tick 1: still 429 -> stays paused, increments probeAttempts and pushes nextProbeAt into future
		const wokeFirst = await runRateLimitPulseTick(orchestrator, db)
		assert.equal(wokeFirst, false)
		assert.equal(db.getCaseQueueState(settlementCase.caseId)?.status, "paused_rate_limit")
		const afterBump = db.loadCasePauseCheckpoint(settlementCase.caseId)
		assert.equal(afterBump?.probeAttempts, 1)
		assert.ok(Date.parse(afterBump!.nextProbeAt) > Date.now())

		// Make probe due again and flip probeResult to healthy
		db.bumpPausedCaseProbe({
			caseId: settlementCase.caseId,
			reason: "rate_limit",
			nextProbeAt: new Date(Date.now() - 1_000).toISOString(),
			message: "Ready to retry",
		})
		probeResult = { ok: true, message: "openai replied: OK" }

		const wokeSecond = await runRateLimitPulseTick(orchestrator, db)
		assert.equal(wokeSecond, true)
		assert.deepEqual(resumedIds, ["PULSE-001"])
		assert.equal(db.getCaseQueueState(settlementCase.caseId)?.status, "queued")
		assert.equal(db.loadCasePauseCheckpoint(settlementCase.caseId), null)
	} finally {
		db.close()
		rmSync(dir, { recursive: true, force: true })
	}
})

test("UI models display Paused Checkpoint status, keep finished specialists Complete, and freeze timers", () => {
	const startedIso = "2026-11-30T08:00:00.000Z"
	const pausedIso = "2026-11-30T08:00:12.000Z"
	const twoHoursLaterMs = Date.parse("2026-11-30T10:00:00.000Z")
	const startedMs = Date.parse(startedIso)

	const entry: CaseStreamEntry = {
		caseId: "PAUSE-UI-001",
		title: "Paused UI Case",
		corridor: "USD -> EUR",
		startedAt: startedMs,
		expectedRoles: ["terms", "wire"],
		phase: "Parallel specialists",
		agents: {
			AuditorAgent: {
				name: "AuditorAgent",
				status: "running",
				startedAt: startedMs,
				segments: [{ startedAt: startedMs }],
				elapsed: "0.0s",
				thinking: true,
				reasoning: "",
				streamText: "",
				finalText: "",
				tools: {},
			},
			TermsAgent: {
				name: "TermsAgent",
				status: "done",
				startedAt: startedMs,
				finishedAt: startedMs + 4000,
				segments: [{ startedAt: startedMs, endedAt: startedMs + 4000 }],
				elapsed: "4.0s",
				thinking: false,
				reasoning: "",
				streamText: "",
				finalText: "SHA valid",
				tools: {},
			},
			WireDetectiveAgent: {
				name: "WireDetectiveAgent",
				status: "paused",
				startedAt: startedMs,
				finishedAt: Date.parse(pausedIso),
				segments: [{ startedAt: startedMs, endedAt: Date.parse(pausedIso) }],
				elapsed: "12.0s",
				thinking: false,
				reasoning: "",
				streamText: "",
				finalText: "",
				tools: {},
			},
		},
		events: [
			{ id: "q1", caseId: "PAUSE-UI-001", timestamp: startedIso, kind: "case.queued", runId: "rp1" },
			{ id: "t1", caseId: "PAUSE-UI-001", timestamp: startedIso, kind: "agent.started", agentName: "TermsAgent", runId: "rp1" },
			{ id: "t2", caseId: "PAUSE-UI-001", timestamp: "2026-11-30T08:00:04.000Z", kind: "agent.completed", agentName: "TermsAgent", text: "SHA valid", runId: "rp1" },
			{
				id: "p1",
				caseId: "PAUSE-UI-001",
				timestamp: pausedIso,
				kind: "case.paused",
				agentName: "WireDetectiveAgent",
				text: "Rate limit reached",
				runId: "rp1",
				payload: { checkpoint: { checkpointId: "CHK-PAUSE-UI-001-XYZ123", reason: "rate_limit" } },
			},
		],
		overlaps: [],
		pending: null,
		pauseCheckpoint: {
			checkpointId: "CHK-PAUSE-UI-001-XYZ123",
			reason: "rate_limit",
			message: "Rate limit reached for gpt-6-luna",
			delegatedRoles: ["terms", "wire"],
			completedRoles: ["terms"],
			nextProbeAt: "2026-11-30T08:00:42.000Z",
			probeAttempts: 0,
			pausedAt: pausedIso,
		},
		verdict: null,
		technical: null,
	}

	const cards = deriveAgentCards(entry, twoHoursLaterMs)
	const overview = deriveOverview(entry, cards, twoHoursLaterMs)
	const timeline = deriveTimeline(entry)

	assert.equal(overview.statusLabel, "Paused · Checkpoint")
	assert.equal(overview.statusTone, "warn")
	assert.equal(overview.activeCount, 0)
	assert.equal(overview.elapsed, "12.0s")
	assert.equal(cards.find((c) => c.name === "TermsAgent")?.status, "done")
	assert.equal(cards.find((c) => c.name === "WireDetectiveAgent")?.status, "paused")
	assert.equal(cards.find((c) => c.name === "AuditorAgent")?.status, "paused")
	const lastTimelineItem = timeline.at(-1)
	assert.equal(lastTimelineItem?.kind, "message")
	if (lastTimelineItem?.kind === "message") {
		assert.equal(lastTimelineItem.tag, "CHK-PAUSE-UI-001-XYZ123")
	}
})
