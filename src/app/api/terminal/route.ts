import { NextResponse } from "next/server"
import { BUILD_PROVENANCE } from "@/core/build-info"
import { getCorridorDb } from "@/core/db/database"
import { fetchEcbMidMarketRate } from "@/core/fx/frankfurter-client"
import { authorizeCorridorRequest, authorizedRequestWorkspaceId } from "@/core/security/authorization"
import { initCorridorOrchestrator } from "@/runtime/orchestrator"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const HELP = [
	"CorridorAudit Mozaik Runtime Console — Command Reference",
	"──────────────────────────────────────────────────────────────────────────",
	"INSPECTION & HEALTH",
	"  status                Show app version, LLM provider, queue counts & gate mode",
	"  health                Verify SQLite store, Raw Vault count & live ECB FX API",
	"  cases                 List all in-memory and SQLite-persisted cases",
	"  inspect <caseId>      Show corridor, specialists & verdict (ex: inspect DEMO-2026-002)",
	"",
	"EXECUTION & BREAKPOINT GATE",
	"  run <caseId>          Queue or re-launch an audit          (ex: run MT103-0001)",
	"  gate risk|step        risk = pause on anomalies only · step = pause every tool",
	"",
	"CONSOLE & TIPS",
	"  help [command]        Show this guide or detailed help    (ex: help inspect)",
	"  clear                 Clear console output  ·  Use ↑/↓ for command history",
]

const COMMAND_HELP: Record<string, string[]> = {
	status: [
		"Usage: status",
		"  Displays app version, active Mozaik runtime, configured LLM provider & model,",
		"  in-memory/SQLite case counts, queue stats, and current human-gate mode.",
	],
	health: [
		"Usage: health",
		"  Verifies SQLite storage (cases, verdicts, Raw Vault, dead-letters), fetches",
		"  the USD/EUR ECB benchmark rate (Frankfurter API + fallback), and checks LLM status.",
	],
	cases: [
		"Usage: cases",
		"  Lists all cases from both in-memory runtime and SQLite persistence with status.",
		"  Tip: copy any case ID (e.g. DEMO-2026-002) into `inspect <caseId>` or `run <caseId>`.",
	],
	inspect: [
		"Usage: inspect <caseId>",
		"  Example: inspect DEMO-2026-002",
		"  Shows the case title, currency corridor, completed specialist agents, and",
		"  final verdict or breakpoint status (works across server restarts via SQLite).",
	],
	run: [
		"Usage: run <caseId>",
		"  Example: run MT103-0001",
		"  Queues a persisted case for immediate 4+1 Mozaik agent execution.",
		"  Requires a configured LLM key in System Settings and no existing final verdict.",
	],
	gate: [
		"Usage: gate <risk|step>",
		"  Examples: gate risk   |   gate step",
		"  Switches the Mozaik InterceptionHandler between risk-only breakpoints (risk)",
		"  and step-by-step tool approval (step), syncing with the top-bar Gate selector.",
	],
	clear: [
		"Usage: clear",
		"  Clears all lines from this local terminal view without affecting SQLite or cases.",
	],
}

function text(value: unknown): string {
	return typeof value === "string" ? value.trim() : ""
}

export async function POST(request: Request) {
	const denied = await authorizeCorridorRequest(request, "analyst")
	if (denied) return denied
	const workspaceId = authorizedRequestWorkspaceId(request)

	try {
		const body = (await request.json()) as { command?: unknown }
		const command = text(body.command)
		if (!command || command.length > 160) {
			return NextResponse.json({ ok: false, output: ["Enter a command (maximum 160 characters)."] }, { status: 400 })
		}

		const [verb, ...args] = command.split(/\s+/)
		const cmd = verb.toLowerCase()
		const orchestrator = initCorridorOrchestrator()
		const { state, router } = orchestrator
		const db = getCorridorDb()

		if (cmd === "help" && args.length === 0) {
			return NextResponse.json({ ok: true, output: HELP })
		}

		if (cmd === "help" && args.length === 1) {
			const topic = args[0].toLowerCase()
			const detail = COMMAND_HELP[topic]
			if (!detail) {
				return NextResponse.json(
					{ ok: false, output: [`No help entry for "${args[0]}". Run \`help\` to list all commands.`] },
					{ status: 400 },
				)
			}
			return NextResponse.json({ ok: true, output: detail })
		}

		if (cmd === "status" && args.length === 0) {
			const p = router.getPublicStatus()
			const summary = db.getWorkspaceDataSummary(workspaceId)
			return NextResponse.json({
				ok: true,
				output: [
					`CorridorAudit v${BUILD_PROVENANCE.appVersion} · ${BUILD_PROVENANCE.sourceRevision} · ${BUILD_PROVENANCE.workingTree} tree`,
					`Runtime: Mozaik @mozaik-ai/core 6.0.0 · provider ${p.label} (${p.mode}) · model ${p.modelName}`,
					`Queue: ${state.queueStats.waiting} waiting · ${state.queueStats.active} active · ${state.queueStats.done} done · ${state.queueStats.failed} failed`,
					`Review gate: ${state.breakpointMode === "risk_only" ? "risk only" : "every tool"} · memory: ${state.casesById.size} · SQLite: ${summary.counts.cases} cases (${summary.counts.verdicts} verdicts)`,
				],
			})
		}

		if (cmd === "health" && args.length === 0) {
			const summary = db.getWorkspaceDataSummary(workspaceId)
			const p = router.getPublicStatus()
			const fx = await fetchEcbMidMarketRate({
				fromCurrency: "USD",
				toCurrency: "EUR",
				valueDate: "latest",
			})
			return NextResponse.json({
				ok: true,
				output: [
					`SQLite store: OK · ${summary.counts.cases} cases · ${summary.counts.verdicts} verdicts · ${summary.counts.rawIngestions} raw vault files · ${summary.counts.deadLetters} dead-letters`,
					`ECB FX Benchmark (USD/EUR): ${fx.midMarketRate} (${fx.source} · date ${fx.ecbRateDate})`,
					`LLM Provider: ${p.label} (${p.mode}) · model ${p.modelName}`,
				],
			})
		}

		if (cmd === "cases" && args.length === 0) {
			const seen = new Set<string>()
			const rows: string[] = []
			for (const c of [...state.casesById.values()].reverse()) {
				seen.add(c.caseId)
				const verdict = state.auditByCaseId.get(c.caseId) ?? db.getAuditVerdict(c.caseId, workspaceId)
				const pending = state.pendingApprovals.has(c.caseId)
				rows.push(`${c.caseId}  ${pending ? "WAITING FOR REVIEW" : verdict?.status ?? "IN PROGRESS"}  ${c.title}`)
			}
			for (const c of db.listPersistedCases(workspaceId)) {
				if (seen.has(c.caseId)) continue
				const verdict = db.getAuditVerdict(c.caseId, workspaceId)
				rows.push(`${c.caseId}  ${verdict?.status ?? "PERSISTED"}  ${c.title}`)
			}
			return NextResponse.json({
				ok: true,
				output: rows.length ? rows : ["No cases are loaded. Upload a source file or send a webhook to start an audit."],
			})
		}

		if (cmd === "gate" && args.length === 1 && ["risk", "step"].includes(args[0].toLowerCase())) {
			state.breakpointMode = args[0].toLowerCase() === "step" ? "step_tool" : "risk_only"
			return NextResponse.json({
				ok: true,
				breakpointMode: state.breakpointMode,
				output: [`Review gate set to ${state.breakpointMode === "risk_only" ? "risk only" : "every tool"}.`],
			})
		}

		if (cmd === "inspect" && args.length === 1) {
			const caseId = args[0].toUpperCase()
			const c = state.casesById.get(caseId) ?? db.listPersistedCases(workspaceId).find((item) => item.caseId === caseId)
			if (!c) {
				return NextResponse.json({ ok: false, output: [`Case ${caseId} was not found in memory or SQLite.`] }, { status: 404 })
			}
			const verdict = state.auditByCaseId.get(caseId) ?? db.getAuditVerdict(caseId, workspaceId)
			const agentNames = [...(state.findingsByRole.get(caseId) ?? [])]
			return NextResponse.json({
				ok: true,
				output: [
					`${caseId} · ${c.title}`,
					`Corridor: ${c.invoice?.expectedAmount.currency ?? c.wire.instructedAmount?.currency ?? "-"} → ${c.wire.settledAmount.currency}`,
					`Specialists complete: ${agentNames.length ? agentNames.join(", ") : verdict ? "completed (persisted)" : "none yet"}`,
					verdict
						? `Verdict: ${verdict.status} · ${verdict.plainEnglishSummary}`
						: state.pendingApprovals.has(caseId)
							? "Status: paused at human review gate."
							: state.casesById.has(caseId)
								? "Status: in progress; no final verdict yet."
								: "Status: persisted in SQLite (not yet audited in this session).",
				],
				verdict,
			})
		}

		if (cmd === "run" && args.length === 1) {
			const caseId = args[0].toUpperCase()
			if (router.getPublicStatus().mode === "unconfigured") {
				return NextResponse.json(
					{ ok: false, output: ["Configure an LLM provider in System Settings before running settlement audits."] },
					{ status: 409 },
				)
			}
			const existingVerdict = state.auditByCaseId.get(caseId) ?? db.getAuditVerdict(caseId, workspaceId)
			if (existingVerdict) {
				return NextResponse.json(
					{ ok: false, output: [`Case ${caseId} already has a final verdict (${existingVerdict.status}).`] },
					{ status: 409 },
				)
			}
			const settlementCase =
				state.casesById.get(caseId) ??
				db.listPersistedCases(workspaceId).find((item) => item.caseId === caseId)
			if (!settlementCase) {
				return NextResponse.json({ ok: false, output: [`Case ${caseId} was not found in memory or SQLite.`] }, { status: 404 })
			}
			void orchestrator.runCase(settlementCase).catch((err) => {
				console.error(`[Terminal] Run failed for ${caseId}:`, err)
			})
			return NextResponse.json(
				{ ok: true, output: [`Queued ${caseId} (${settlementCase.title}) for Mozaik audit.`] },
				{ status: 202 },
			)
		}

		return NextResponse.json(
			{ ok: false, output: [`Unknown command: ${command}. Enter help for supported commands.`] },
			{ status: 400 },
		)
	} catch (err) {
		return NextResponse.json({ ok: false, output: [err instanceof Error ? err.message : String(err)] }, { status: 400 })
	}
}
