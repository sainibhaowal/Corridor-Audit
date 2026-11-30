import { NextResponse } from "next/server"
import { getCorridorDb } from "@/core/db/database"
import { authorizeCorridorRequest, authorizedRequestWorkspaceId } from "@/core/security/authorization"
import { initCorridorOrchestrator } from "@/runtime/orchestrator"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request, context: { params: Promise<{ caseId: string }> }) {
	const denied = await authorizeCorridorRequest(request, "analyst")
	if (denied) return denied
	const workspaceId = authorizedRequestWorkspaceId(request)
	const { caseId } = await context.params
	const orchestrator = initCorridorOrchestrator()

	if (orchestrator.router.getPublicStatus().mode === "unconfigured") {
		return NextResponse.json(
			{ ok: false, error: "Configure an LLM provider before launching queued settlement audits." },
			{ status: 409 },
		)
	}
	if (orchestrator.state.auditByCaseId.has(caseId)) {
		return NextResponse.json({ ok: false, error: "This case already has a final verdict." }, { status: 409 })
	}

	const db = getCorridorDb()
	const queueStatus = db.getCaseQueueState(caseId, workspaceId)?.status
	if (queueStatus === "paused_rate_limit") {
		const resumed = orchestrator.resumePausedCase(caseId, "manual")
		if (resumed) {
			return NextResponse.json({ ok: true, caseId, status: "resumed" }, { status: 202 })
		}
	}
	if (queueStatus === "dead_letter") {
		// A manual re-run starts a fresh queue attempt after the automatic retry budget was exhausted.
		db.retryDeadLetterCase(caseId, workspaceId)
	}

	const settlementCase =
		orchestrator.state.casesById.get(caseId) ??
		db
			.listPersistedCases(workspaceId)
			.find((candidate) => candidate.caseId === caseId)

	if (!settlementCase) {
		return NextResponse.json({ ok: false, error: "Case not found in this workspace." }, { status: 404 })
	}

	void orchestrator.runCase(settlementCase).catch((error) => {
		console.error(`[CaseQueue] Manual launch failed for ${caseId}:`, error)
	})
	return NextResponse.json({ ok: true, caseId, status: "queued" }, { status: 202 })
}
