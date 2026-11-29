"use client"

import { useEffect, useMemo, useRef } from "react"
import { AlertCircle, Bot, Check, ChevronDown, ChevronRight, Circle, CircleCheck, LoaderCircle, Wrench } from "lucide-react"
import type { TrajectoryEvent } from "@/core/types"
import type { AuditVerdict } from "@/core/types"
import type { CaseStreamEntry } from "./corridor-types"
import { Card } from "./ui/card"
import { deriveSpecialistStatuses, publicConversationEvents } from "./agent-conversation-model"
import { MarkdownContent } from "@/components/markdown-content"

function SpecialistRail({ events }: { events: TrajectoryEvent[] }) {
	const lanes = deriveSpecialistStatuses(events)
	return <div className="grid grid-cols-2 gap-2 border-b border-[#1c2a33] bg-[#0a1117] px-4 py-3 sm:grid-cols-4 sm:px-6" aria-label="Specialist execution status">
		{lanes.map((lane) => <div key={lane.role} className="flex min-w-0 items-center gap-2 rounded-md border border-[#202f36] bg-[#0c151b] px-2.5 py-2">
			<span className={`h-1.5 w-1.5 shrink-0 rounded-full ${lane.status === "Completed" ? "bg-emerald-400" : lane.status === "Failed" ? "bg-rose-400" : lane.status === "Running" ? "bg-sky-400 animate-pulse" : lane.status === "Queued" ? "bg-amber-300" : "bg-slate-600"}`} />
			<span className="min-w-0 flex-1 truncate text-[11px] font-medium text-[#c7d5d8]">{lane.label}</span><span className={`text-[9px] ${lane.status === "Failed" ? "text-rose-300" : "text-[#82969d]"}`}>{lane.status}</span>
		</div>)}
	</div>
}

type ToolItem = {
	kind: "tool"
	callId: string
	name: string
	status: string
	durationMs?: number
	argsJson?: string
	resultJson?: string
	roles?: string[]
	sourceRefs?: unknown[]
	children?: Turn[]
}
type TextItem = { kind: "text"; text: string }
type Turn = {
	kind: "turn"
	id: string
	agent: string
	startedAt: string
	status: "queued" | "running" | "done" | "error"
	parentCallId?: string
	parts: Array<ToolItem | TextItem>
	delegated: string[]
}
type Notice = { id: string; kind: "notice"; title: string; detail?: string; status?: string; verdict?: AuditVerdict }
type Row = Turn | Notice

const AGENT_LABELS: Record<string, string> = {
	AuditorAgent: "Lead auditor",
	TermsAgent: "Terms review",
	FxBenchmarkAgent: "FX benchmark",
	WireDetectiveAgent: "Wire reconciliation",
	DuplicateAnomalyAgent: "Anomaly scan",
}
const ROLE_LABELS: Record<string, string> = { terms: "Terms review", fx: "FX benchmark", wire: "Wire reconciliation", anomaly: "Anomaly scan" }

function parseObject(value?: string): unknown {
	if (!value) return undefined
	try { return JSON.parse(value) } catch { return value }
}

function prettyJson(value?: string): string {
	const parsed = parseObject(value)
	if (parsed === undefined) return "No details recorded"
	return typeof parsed === "string" ? parsed : JSON.stringify(parsed, null, 2)
}

function friendlyTool(name: string): string {
	return name.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function formatMinor(amountMinor: number, currency: string): string {
	try { return new Intl.NumberFormat(undefined, { style: "currency", currency, minimumFractionDigits: 2 }).format(amountMinor / 100) }
	catch { return `${(amountMinor / 100).toFixed(2)} ${currency}` }
}

export function makeTranscript(events: TrajectoryEvent[]): Row[] {
	const rows: Row[] = []
	const active = new Map<string, Turn>()
	const turnsByAgent = new Map<string, Turn[]>()
	const ensureTurn = (agent = "CorridorAudit", timestamp = new Date().toISOString(), parentCallId?: string): Turn => {
		const eventRun = currentRunId
		const key = `${eventRun}:${agent}`
		let turn = active.get(key)
		if (!turn) {
			turn = { kind: "turn", id: `${eventRun}-${agent}-${timestamp}-${turnsByAgent.get(key)?.length ?? 0}`, agent, startedAt: timestamp, status: "running", parts: [], delegated: [], parentCallId }
			rows.push(turn)
			active.set(key, turn)
			turnsByAgent.set(key, [...(turnsByAgent.get(key) ?? []), turn])
		}
		else if (!turn.parentCallId && parentCallId) turn.parentCallId = parentCallId
		return turn
	}
	let currentRunId = "legacy"
	const appendText = (turn: Turn, text: string) => {
		if (!text.trim()) return
		const previous = turn.parts.at(-1)
		if (previous?.kind === "text") previous.text += text
		else turn.parts.push({ kind: "text", text })
	}

	for (const event of publicConversationEvents(events)) {
		currentRunId = event.runId || "legacy"
		const agent = event.agentName || "CorridorAudit"
		switch (event.kind) {
			case "case.queued":
				rows.push({ id: event.id, kind: "notice", title: "Audit queued", detail: event.text && !/queued .*launching/i.test(event.text) ? event.text : undefined, status: "running" })
				break
			case "agent.started": {
				const key = `${currentRunId}:${agent}`
				const previous = active.get(key)
				if (previous?.status === "queued" && previous.parts.length === 0) {
					previous.status = "running"
					break
				}
				if (previous) {
					previous.status = "done"
					active.delete(key)
				}
				ensureTurn(agent, event.timestamp, event.parentCallId).status = "running"
				break
			}
			case "agent.thinking":
				ensureTurn(agent, event.timestamp)
				break
			case "agent.reasoning": break
			case "agent.queued": {
				const turn = ensureTurn(agent, event.timestamp, event.parentCallId)
				turn.status = "queued"
				break
			}
			case "agent.stream":
				appendText(ensureTurn(agent, event.timestamp, event.parentCallId), event.text ?? "")
				break
			case "agent.completed": {
				const turn = ensureTurn(agent, event.timestamp, event.parentCallId)
				if (!turn.parts.some((part) => part.kind === "text") && event.text) appendText(turn, event.text)
				turn.status = event.status === "error" ? "error" : "done"
				active.delete(`${currentRunId}:${agent}`)
				break
			}
			case "agent.failed": {
				const turn = ensureTurn(agent, event.timestamp, event.parentCallId)
				turn.status = "error"
				if (event.text) appendText(turn, event.text)
				active.delete(`${currentRunId}:${agent}`)
				break
			}
			case "tool.started":
			case "tool.completed": {
				const turn = ensureTurn(agent, event.timestamp, event.parentCallId)
				const callId = event.callId || `${event.toolName ?? "tool"}-${event.id}`
				let tool = turn.parts.find((part): part is ToolItem => part.kind === "tool" && part.callId === callId)
				if (!tool) {
					tool = { kind: "tool", callId, name: event.toolName || "tool", status: "running" }
					turn.parts.push(tool)
				}
				tool.name = event.toolName || tool.name
				tool.argsJson = event.argsJson || tool.argsJson
				tool.resultJson = event.resultJson || tool.resultJson
				tool.durationMs = event.durationMs ?? tool.durationMs
				tool.sourceRefs = event.sourceRefs ?? tool.sourceRefs
				if (event.kind === "tool.completed") tool.status = event.status || "ok"
				break
			}
			case "subagents.delegated": {
				const roles = event.payload?.roles
				if (Array.isArray(roles)) {
					const turn = ensureTurn(agent, event.timestamp, event.parentCallId)
					turn.delegated = roles.filter((role): role is string => typeof role === "string")
					const delegateTool = turn.parts.find((part): part is ToolItem => part.kind === "tool" && part.callId === event.parentCallId)
					if (delegateTool) delegateTool.roles = turn.delegated
				}
				break
			}
			case "phase.changed": {
				break
			}
			case "overlap.updated":
				rows.push({ id: event.id, kind: "notice", title: "Cross-check recorded", detail: event.text, status: event.status })
				break
			case "breakpoint.paused":
				rows.push({ id: event.id, kind: "notice", title: "Human review required", detail: event.text, status: "paused" })
				break
			case "breakpoint.resolved":
				rows.push({ id: event.id, kind: "notice", title: "Review decision recorded", detail: event.text, status: "ok" })
				break
			case "ledger.entry":
				rows.push({ id: event.id, kind: "notice", title: "Ledger entry recorded", detail: event.text, status: event.status })
				break
			case "audit.verdict":
				rows.push({ id: event.id, kind: "notice", title: "Final audit result", verdict: event.payload?.verdict as AuditVerdict | undefined, status: "ok" })
				break
			case "error":
				rows.push({ id: event.id, kind: "notice", title: "Run error", detail: event.text, status: "error" })
				break
			default:
				break
		}
	}

	const turns = rows.filter((row): row is Turn => row.kind === "turn")
	const tools = new Map<string, ToolItem>()
	for (const turn of turns) for (const part of turn.parts) if (part.kind === "tool") tools.set(part.callId, part)
	for (let index = rows.length - 1; index >= 0; index--) {
		const row = rows[index]
		if (row.kind !== "turn" || !row.parentCallId) continue
		const parent = tools.get(row.parentCallId)
		if (!parent) continue
		parent.children = [...(parent.children ?? []), row]
		rows.splice(index, 1)
	}
	return rows
}

function ToolCall({ tool, expanded, onToggle, expandedTools, onExpandedToolsChange }: { tool: ToolItem; expanded: boolean; onToggle: () => void; expandedTools: Record<string, boolean>; onExpandedToolsChange: (value: Record<string, boolean> | ((previous: Record<string, boolean>) => Record<string, boolean>)) => void }) {
	const failed = tool.status === "error" || tool.status === "failed"
	return (
		<div className={`overflow-hidden rounded-lg border ${failed ? "border-rose-500/40 bg-rose-950/10" : "border-[#26343d] bg-[#0a1117]"}`}>
			<button type="button" onClick={onToggle} aria-expanded={expanded} className="flex min-h-10 w-full items-center gap-2 px-3 text-left hover:bg-white/[0.025]">
				{expanded ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#91a4ac]" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#91a4ac]" />}
				<Wrench className="h-3.5 w-3.5 shrink-0 text-[#70dbc0]" />
				<span className="min-w-0 flex-1 truncate font-mono text-xs text-[#d9e4e7]">{friendlyTool(tool.name)}</span>
				<span className={`text-[11px] font-medium ${failed ? "text-rose-300" : tool.status === "running" ? "text-sky-300" : "text-[#91a4ac]"}`}>{failed ? "Failed" : tool.status === "running" ? "Running" : "Completed"}</span>
				{tool.sourceRefs && <span className="text-[10px] text-[#81949a]">{tool.sourceRefs.length} refs</span>}
				{tool.durationMs != null && <span className="font-mono text-[10px] text-[#71858c]">{tool.durationMs} ms</span>}
			</button>
			{tool.roles && tool.roles.length > 0 && <div className="flex flex-wrap gap-1.5 border-t border-[#26343d] px-3 py-2">{tool.roles.map((role) => <span key={role} className="rounded-full border border-[#29434c] bg-[#101c22] px-2 py-0.5 text-[10px] text-[#a9c6ce]">{ROLE_LABELS[role] ?? role}</span>)}</div>}
			{tool.children && tool.children.length > 0 && <div className="space-y-2 border-t border-[#26343d] bg-[#0c141a] p-2.5">{tool.children.map((child) => <div key={child.id} className="rounded-md border border-[#25343b] bg-[#0b1218] p-2.5"><div className="mb-1.5 flex items-center justify-between gap-2"><span className="text-[10px] font-semibold text-[#c9d8da]">{AGENT_LABELS[child.agent] ?? child.agent}</span><span className={`text-[9px] ${child.status === "error" ? "text-rose-300" : child.status === "done" ? "text-emerald-300" : "text-sky-300"}`}>{child.status === "error" ? "Failed" : child.status === "done" ? "Completed" : "Working"}</span></div>{child.parts.map((part, index) => part.kind === "text" ? <MarkdownContent key={index} markdown={part.text} className="text-[11px] leading-5 text-[#aebfc3]" /> : <ToolCall key={part.callId} tool={part} expanded={expandedTools[part.callId] ?? (part.status === "error" || part.status === "failed")} onToggle={() => onExpandedToolsChange((previous) => ({ ...previous, [part.callId]: !(previous[part.callId] ?? (part.status === "error" || part.status === "failed")) }))} expandedTools={expandedTools} onExpandedToolsChange={onExpandedToolsChange} />)}</div>)}</div>}
			{expanded && <div className="grid gap-2 border-t border-[#26343d] p-3 md:grid-cols-2">
				<div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#71858c]">Input</div><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md bg-[#070c10] p-2.5 font-mono text-[11px] leading-5 text-[#b9c9ce]">{prettyJson(tool.argsJson)}</pre></div>
				<div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#71858c]">{failed ? "Error details" : "Output"}</div><pre className={`max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md bg-[#070c10] p-2.5 font-mono text-[11px] leading-5 ${failed ? "text-rose-200" : "text-[#b9c9ce]"}`}>{prettyJson(tool.resultJson)}</pre></div>
				{tool.sourceRefs && tool.sourceRefs.length > 0 && <div className="md:col-span-2"><div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#71858c]">Evidence references · {tool.sourceRefs.length}</div><pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-[#070c10] p-2.5 font-mono text-[10px] leading-4 text-[#9db3ba]">{JSON.stringify(tool.sourceRefs, null, 2)}</pre></div>}
			</div>}
		</div>
	)
}

function NoticeRow({ row }: { row: Notice }) {
	const error = row.status === "error" || row.status === "failed"
	const paused = row.status === "paused"
	const Icon = error ? AlertCircle : row.status === "ok" ? CircleCheck : paused ? Circle : LoaderCircle
	return <div className={`flex gap-3 rounded-lg border px-3.5 py-3 ${error ? "border-rose-500/30 bg-rose-950/10" : paused ? "border-amber-500/30 bg-amber-950/10" : "border-[#202e37] bg-[#0b1218]"}`}>
		<Icon className={`mt-0.5 h-4 w-4 shrink-0 ${error ? "text-rose-300" : paused ? "text-amber-300" : row.status === "ok" ? "text-emerald-300" : "text-sky-300"}`} />
		<div className="min-w-0 flex-1"><div className="text-xs font-semibold text-[#dce7e9]">{row.title}</div>{row.detail && <MarkdownContent markdown={row.detail} className="mt-1 text-xs leading-5 text-[#9eb0b6]" />}
				{row.verdict && <div className="mt-3 rounded-lg border border-[#27433e] bg-[#0a1515] p-3">
			<div className="flex flex-wrap items-center justify-between gap-2"><span className="rounded border border-[#28584e] px-2 py-1 font-mono text-[11px] font-bold text-[#76e0be]">{row.verdict.status}</span><span className="font-mono text-[10px] text-[#83979c]">{row.verdict.invoiceId} · {row.verdict.wireId}</span></div>
			<MarkdownContent markdown={row.verdict.plainEnglishSummary} className="mt-2 text-xs leading-5 text-[#c4d2d4]" />
			<div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Invoiced", row.verdict.numbers.invoicedMinor, row.verdict.numbers.invoicedCurrency], ["Settled", row.verdict.numbers.settledMinor, row.verdict.numbers.settledCurrency], ["Fee flag", row.verdict.numbers.recoverableFeeMinor, row.verdict.numbers.settledCurrency], ["Variance", row.verdict.numbers.unexplainedVarianceMinor, row.verdict.numbers.settledCurrency]].map(([label, amount, currency]) => <div key={String(label)} className="rounded-md border border-[#202f36] bg-[#0b1218] p-2"><div className="text-[9px] uppercase tracking-wider text-[#83979c]">{label}</div><div className="mt-1 font-mono text-[11px] text-[#d4e0e1]">{typeof amount === "number" ? formatMinor(amount, String(currency)) : "—"}</div></div>)}</div>
			<details className="mt-2 text-[10px] text-[#91a4ac]"><summary className="cursor-pointer">Evidence references ({row.verdict.sourceRefs.length})</summary><pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded bg-[#070c10] p-2 font-mono">{JSON.stringify(row.verdict.sourceRefs, null, 2)}</pre></details>
		</div>}</div>
	</div>
}

export function AgentConversation({
	entry,
	sseConnected,
	expandedTools,
	onExpandedToolsChange,
}: {
	entry: CaseStreamEntry | null
	sseConnected: boolean
	expandedTools: Record<string, boolean>
	onExpandedToolsChange: (value: Record<string, boolean> | ((previous: Record<string, boolean>) => Record<string, boolean>)) => void
}) {
	const bottomRef = useRef<HTMLDivElement>(null)
	const scrollRef = useRef<HTMLDivElement>(null)
	const followBottom = useRef(true)
	const rows = useMemo(() => makeTranscript(entry?.events ?? []), [entry?.events])
	useEffect(() => { if (followBottom.current) bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }) }, [rows.length, entry?.events.at(-1)?.id])

	return <Card className="overflow-hidden">
		<div className="flex items-center justify-between border-b border-[#1c2a33] px-4 py-3">
			<div className="flex min-w-0 items-center gap-2.5"><span className="h-2 w-2 shrink-0 rounded-full bg-[#62e1c3]" /><div className="min-w-0"><h2 className="text-sm font-semibold text-[#e3edef]">Agent conversation</h2>{entry && <p className="truncate text-[11px] text-[#81949a]">{entry.caseId} · {entry.title}</p>}</div></div>
			<span className={`rounded-md border px-2 py-1 text-[10px] font-semibold ${sseConnected ? "border-[#1c2a33] text-[#9fb2b8]" : "border-amber-500/40 text-amber-300"}`}>{sseConnected ? "Live" : "Reconnecting"}</span>
		</div>
		{entry && <SpecialistRail events={entry.events} />}
		<div ref={scrollRef} onScroll={(event) => { const el = event.currentTarget; followBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120 }} className="max-h-[min(72vh,820px)] min-h-[280px] space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
			{!entry ? <div className="flex min-h-[240px] items-center justify-center text-center"><div><Bot className="mx-auto mb-3 h-7 w-7 text-[#62e1c3]" /><p className="text-sm font-medium text-[#dce7e9]">Your audit conversation will appear here</p><p className="mt-1 text-xs text-[#81949a]">Upload a source file to start an agent run.</p></div></div> : rows.length === 0 ? <div className="flex min-h-[220px] items-center justify-center text-center"><div><Bot className="mx-auto mb-3 h-5 w-5 text-[#81949a]" /><p className="text-sm font-medium text-[#dce7e9]">No saved agent activity for this case</p><p className="mt-1 max-w-sm text-xs leading-5 text-[#81949a]">Launch an audit to create a live conversation. Older cases without a saved trace remain available in the case file.</p></div></div> : rows.map((row) => row.kind === "notice" ? <NoticeRow key={row.id} row={row} /> : <article key={row.id} className="flex gap-3">
				<div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#235247] bg-[#0c211d] text-[#62e1c3]"><Bot className="h-4 w-4" /></div>
				<div className="min-w-0 flex-1 space-y-2.5">
					<div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold text-[#e3edef]">{AGENT_LABELS[row.agent] ?? row.agent}</span>{row.status === "queued" ? <span className="inline-flex items-center gap-1.5 text-[10px] text-amber-300"><Circle className="h-2.5 w-2.5" />Queued</span> : row.status === "running" ? <span className="inline-flex items-center gap-1.5 text-[10px] text-sky-300"><LoaderCircle className="h-3 w-3 animate-spin" />Working</span> : row.status === "error" ? <span className="text-[10px] text-rose-300">Error</span> : <span className="inline-flex items-center gap-1 text-[10px] text-[#81949a]"><Check className="h-3 w-3" />Finished</span>}</div>
					{row.delegated.length > 0 && <div className="rounded-lg border border-[#26343d] bg-[#0a1117] px-3 py-2.5"><div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[#81949a]">Delegated specialists</div><div className="flex flex-wrap gap-1.5">{row.delegated.map((role) => <span key={role} className="rounded-full border border-[#29434c] bg-[#101c22] px-2.5 py-1 text-[10px] text-[#b7c9ce]">{ROLE_LABELS[role] ?? role}</span>)}</div></div>}
					{row.parts.map((part, index) => part.kind === "text" ? <MarkdownContent key={`text-${index}`} markdown={part.text} className="rounded-xl rounded-tl-sm border border-[#202e37] bg-[#111a21] px-3.5 py-3 text-[13px] leading-6 text-[#d1dcdf]" /> : <ToolCall key={part.callId} tool={part} expanded={expandedTools[part.callId] ?? (part.status === "error" || part.status === "failed")} onToggle={() => onExpandedToolsChange((previous) => ({ ...previous, [part.callId]: !(previous[part.callId] ?? (part.status === "error" || part.status === "failed")) }))} expandedTools={expandedTools} onExpandedToolsChange={onExpandedToolsChange} />)}
					{row.parts.length === 0 && row.status === "running" && <div className="flex items-center gap-2 rounded-lg border border-[#202e37] bg-[#0b1218] px-3 py-2.5 text-xs text-[#91a4ac]"><LoaderCircle className="h-3.5 w-3.5 animate-spin text-sky-300" />Thinking…</div>}
				</div>
			</article>)}
			<div ref={bottomRef} />
		</div>
	</Card>
}
