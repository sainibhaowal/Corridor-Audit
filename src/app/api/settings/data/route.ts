import { NextResponse } from "next/server"
import { z } from "zod"
import { DEFAULT_WORKSPACE_ID, getCorridorDb } from "@/core/db/database"
import { authorizeCorridorRequest } from "@/core/security/authorization"
import { initCorridorOrchestrator } from "@/runtime/orchestrator"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const DataActionSchema = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("delete_selected_cases"),
		caseIds: z.array(z.string().trim().min(1)).min(1).max(200),
	}),
	z.object({
		action: z.literal("clear_queued_failed"),
	}),
	z.object({
		action: z.literal("clear_raw_vault"),
	}),
	z.object({
		action: z.literal("full_reset"),
	}),
])

function clearCaseFromMemory(caseId: string) {
	const { state } = initCorridorOrchestrator()
	state.casesById.delete(caseId)
	state.auditByCaseId.delete(caseId)
	state.pendingApprovals.delete(caseId)
	state.findingsByRole.delete(caseId)
	state.expectedRolesByCaseId.delete(caseId)
	state.trajectoryByCaseId.delete(caseId)
}

function resetMemoryState() {
	const { state } = initCorridorOrchestrator()
	state.casesById.clear()
	state.auditByCaseId.clear()
	state.pendingApprovals.clear()
	state.findingsByRole.clear()
	state.expectedRolesByCaseId.clear()
	state.trajectoryByCaseId.clear()
	state.ledgerEvents.length = 0
	state.queueStats.waiting = 0
	state.queueStats.active = 0
	state.queueStats.done = 0
	state.queueStats.failed = 0
}

export async function GET(request: Request) {
	const denied = await authorizeCorridorRequest(request, "viewer")
	if (denied) return denied

	const db = getCorridorDb()
	const summary = db.getWorkspaceDataSummary(DEFAULT_WORKSPACE_ID)
	return NextResponse.json({ ok: true, ...summary })
}

export async function POST(request: Request) {
	const denied = await authorizeCorridorRequest(request, "controller")
	if (denied) return denied

	try {
		const raw = await request.json()
		const parsed = DataActionSchema.safeParse(raw)
		if (!parsed.success) {
			return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid data control action." }, { status: 400 })
		}

		const db = getCorridorDb()
		const body = parsed.data
		let message = "Data updated."

		if (body.action === "delete_selected_cases") {
			const deleted = db.deleteCasesByIds(body.caseIds, DEFAULT_WORKSPACE_ID)
			for (const id of body.caseIds) clearCaseFromMemory(id)
			const { state } = initCorridorOrchestrator()
			state.queueStats.waiting = db.countQueuedCases(DEFAULT_WORKSPACE_ID)
			message = `Removed ${deleted} selected case${deleted === 1 ? "" : "s"}.`
		} else if (body.action === "clear_queued_failed") {
			const before = db.getWorkspaceDataSummary(DEFAULT_WORKSPACE_ID).cases.filter((c) => !c.hasVerdict).map((c) => c.caseId)
			const deleted = db.clearNonCompletedCases(DEFAULT_WORKSPACE_ID)
			for (const id of before) clearCaseFromMemory(id)
			const { state } = initCorridorOrchestrator()
			state.queueStats.waiting = db.countQueuedCases(DEFAULT_WORKSPACE_ID)
			state.queueStats.failed = 0
			message = `Cleared ${deleted} queued/failed case${deleted === 1 ? "" : "s"}.`
		} else if (body.action === "clear_raw_vault") {
			const deleted = db.clearRawIngestions(DEFAULT_WORKSPACE_ID)
			message = `Purged ${deleted} raw vault payload${deleted === 1 ? "" : "s"}.`
		} else if (body.action === "full_reset") {
			db.resetWorkspaceOperationalData(DEFAULT_WORKSPACE_ID)
			resetMemoryState()
			message = "Full database reset complete. All cases, verdicts, queue jobs, and raw vault records were cleared."
		}

		const summary = db.getWorkspaceDataSummary(DEFAULT_WORKSPACE_ID)
		return NextResponse.json({ ok: true, message, ...summary })
	} catch (err) {
		return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 })
	}
}
