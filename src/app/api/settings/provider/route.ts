import { NextResponse } from "next/server"
import { PROVIDER_DEFAULTS, type ProviderId } from "@/core/llm/providers"
import { getCorridorDb } from "@/core/db/database"
import { initCorridorOrchestrator } from "@/runtime/orchestrator"
import { authorizeCorridorRequest } from "@/core/security/authorization"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
	const denied = await authorizeCorridorRequest(request, "owner")
	if (denied) return denied
	try {
		const body = (await request.json()) as {
			provider?: ProviderId
			modelName?: string
			modelDisplayName?: string
			apiKey?: string
			baseURL?: string
			breakpointMode?: "risk_only" | "step_tool"
		}
		const orchestrator = initCorridorOrchestrator()
		let resumedPausedCount = 0
		if (body.provider) {
			if (!Object.hasOwn(PROVIDER_DEFAULTS, body.provider)) {
				return NextResponse.json({ error: "Unknown LLM provider." }, { status: 400 })
			}
			const saved = getCorridorDb().getLlmProviderSettings(body.provider)
			const credentialToPersist = body.apiKey?.trim() || saved?.apiKey
			orchestrator.router.updateConfig({
				provider: body.provider,
				modelName: body.modelName,
				modelDisplayName: body.modelDisplayName,
				apiKey: credentialToPersist,
				baseURL: body.baseURL,
			})
			const active = orchestrator.router.getConfig()
			getCorridorDb().saveLlmProviderSettings({
				provider: active.provider,
				modelName: active.modelName,
				modelDisplayName: body.modelDisplayName,
				baseURL: active.baseURL || PROVIDER_DEFAULTS[active.provider].baseURL || "",
				apiKey: credentialToPersist,
			})
			resumedPausedCount = orchestrator.resumeAllPausedCases("settings_change")
		}
		if (body.breakpointMode === "risk_only" || body.breakpointMode === "step_tool") {
			orchestrator.state.breakpointMode = body.breakpointMode
		}
		return NextResponse.json({
			ok: true,
			provider: orchestrator.router.getPublicStatus(),
			breakpointMode: orchestrator.state.breakpointMode,
			resumedPausedCount,
		})
	} catch (err) {
		return NextResponse.json(
			{ error: err instanceof Error ? err.message : String(err) },
			{ status: 400 },
		)
	}
}
