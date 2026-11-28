import test from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { CorridorDatabase } from "../src/core/db/database"
import { CorridorState } from "../src/runtime/corridor-runtime"
import { deriveSpecialistStatuses, publicConversationEvents } from "../src/components/agent-conversation-model"
import { makeTranscript } from "../src/components/agent-conversation"
import type { SettlementCase, TrajectoryEvent } from "../src/core/types"

test("case trajectory is encrypted, ordered, idempotent, and replayable by cursor", () => {
	const dir = mkdtempSync(join(tmpdir(), "corridor-trace-"))
	const dbPath = join(dir, "corridor.sqlite")
	try {
		const db = new CorridorDatabase(dbPath)
		const settlementCase: SettlementCase = {
			caseId: "TRACE-0001",
			title: "Trace persistence test",
			channelLabel: "Synthetic transfer",
			settlementEvidence: "observed",
			wire: {
				wireId: "WIRE-TRACE-1",
				format: "bank_csv",
				valueDate: "2026-11-28",
				settledAmount: { amountMinor: 12500, currency: "USD" },
				senderCharges: [],
				receiverCharges: [],
			},
			createdAt: "2026-11-28T12:00:00.000Z",
		}
		db.saveCase(settlementCase)
		const event = (id: string, text: string): TrajectoryEvent => ({
			id,
			caseId: settlementCase.caseId,
			timestamp: "2026-11-28T12:00:00.000Z",
			kind: "agent.completed",
			text,
			runId: "run-trace-1",
			role: "terms",
			parentCallId: "delegate-call-1",
		})
		const first = db.appendCaseTrajectoryEvent(event("trace-event-1", "CONFIDENTIAL TRACE PAYLOAD"))
		const repeated = db.appendCaseTrajectoryEvent(event("trace-event-1", "different content ignored by idempotency"))
		const second = db.appendCaseTrajectoryEvent(event("trace-event-2", "second event"))
		assert.ok(first.sequence)
		assert.equal(repeated.sequence, first.sequence)
		assert.equal(db.listCaseTrajectoryEvents(settlementCase.caseId)[0]?.parentCallId, "delegate-call-1")
		assert.ok(second.sequence! > first.sequence!)
		assert.deepEqual(db.listCaseTrajectoryEvents(settlementCase.caseId).map((item) => item.id), ["trace-event-1", "trace-event-2"])
		assert.deepEqual(db.listCaseTrajectoryEvents(settlementCase.caseId, "another-workspace"), [])
		assert.throws(() => db.appendCaseTrajectoryEvent(event("wrong-workspace", "private"), "another-workspace"), /outside workspace/)
		assert.deepEqual(db.listTrajectoryEventsAfter("ws-default", first.sequence!).map((item) => item.id), ["trace-event-2"])
		db.close()
		assert.equal(readFileSync(dbPath).toString("utf8").includes("CONFIDENTIAL TRACE PAYLOAD"), false)
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
})

test("agent failure rejects the case barrier immediately and is recorded with its source", async () => {
	const state = new CorridorState()
	state.beginCaseRun("FAIL-0001", "run-fail-1")
	const waiting = state.waitForCaseVerdict("FAIL-0001", 30_000)
	state.failCaseRun("FAIL-0001", "run-fail-1", "provider", "Provider request failed", "TermsAgent")
	await assert.rejects(waiting, /Provider request failed/)
	const failure = state.trajectoryByCaseId.get("FAIL-0001")?.at(-1)
	assert.equal(failure?.kind, "agent.failed")
	assert.equal(failure?.failureSource, "provider")
	assert.equal(state.isCurrentRun("FAIL-0001", "run-fail-0"), false)
})

test("specialist rail reports only delegated roles and reflects real queue, run, completion, and failure events", () => {
	const base = (id: string, kind: TrajectoryEvent["kind"], role?: TrajectoryEvent["role"]): TrajectoryEvent => ({
		id, kind, caseId: "STATUS-0001", timestamp: "2026-11-28T12:00:00.000Z", runId: "run-current", role,
	})
	const events: TrajectoryEvent[] = [
		{ ...base("delegate", "subagents.delegated"), payload: { roles: ["terms", "wire", "anomaly"] } },
		base("terms-queued", "agent.queued", "terms"),
		base("wire-started", "agent.started", "wire"),
		base("anomaly-failed", "agent.failed", "anomaly"),
		base("wire-complete", "agent.completed", "wire"),
		{ ...base("private", "agent.reasoning", "terms"), text: "private trace must not render" },
	]
	const statuses = Object.fromEntries(deriveSpecialistStatuses(events).map((item) => [item.role, item.status]))
	assert.deepEqual(statuses, { terms: "Queued", fx: "Not selected", wire: "Completed", anomaly: "Failed" })
	assert.equal(publicConversationEvents(events).some((event) => event.kind === "agent.reasoning"), false)
})

test("conversation turn stays queued until the provider starts it", () => {
	const base = (id: string, kind: TrajectoryEvent["kind"]): TrajectoryEvent => ({
		id, kind, caseId: "TURN-0001", timestamp: "2026-11-28T12:00:00.000Z", runId: "run-turn-1", agentName: "TermsAgent",
	})
	const queued = base("turn-queued", "agent.queued")
	const started = base("turn-started", "agent.started")
	const completed = base("turn-completed", "agent.completed")
	const status = (events: TrajectoryEvent[]) => makeTranscript(events).find((row) => row.kind === "turn")?.status

	assert.equal(status([queued]), "queued")
	assert.equal(status([queued, started]), "running")
	assert.equal(status([queued, started, completed]), "done")
})
