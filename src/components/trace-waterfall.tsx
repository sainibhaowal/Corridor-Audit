"use client"

import { useMemo, useRef, useState } from "react"
import { Clock3, Layers3 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import type { CaseStreamEntry } from "./corridor-types"

interface TraceWaterfallProps {
	entry: CaseStreamEntry
}

interface WaterfallSpan {
	id: string
	label: string
	agentName: string
	kind: "agent" | "tool" | "breakpoint"
	startOffsetMs: number
	durationMs: number
	status: string
}

const LANE_COLOR: Record<string, string> = {
	TermsAgent: "#38bdf8",
	FxBenchmarkAgent: "#f59e0b",
	WireDetectiveAgent: "#34d399",
	DuplicateAnomalyAgent: "#fb7185",
	AuditorAgent: "#a78bfa",
}

const AXIS_TICKS = [0, 25, 50, 75, 100]

function formatDuration(ms: number): string {
	if (ms >= 10_000) return `${(ms / 1_000).toFixed(1)} s`
	if (ms >= 1_000) return `${(ms / 1_000).toFixed(2)} s`
	return `${Math.round(ms)} ms`
}

export function TraceWaterfall({ entry }: TraceWaterfallProps) {
	const timelineRef = useRef<HTMLDivElement | null>(null)
	const [hoveredSpan, setHoveredSpan] = useState<{
		span: WaterfallSpan
		x: number
		y: number
		width: number
		height: number
	} | null>(null)

	const { spans, totalDurationMs } = useMemo(() => {
		const agents = Object.values(entry.agents || {})
		if (agents.length === 0) return { spans: [] as WaterfallSpan[], totalDurationMs: 1 }

		const baseMs = entry.startedAt || Math.min(...agents.map((agent) => agent.startedAt || Date.now()))
		const out: WaterfallSpan[] = []
		const startsByCall = new Map<string, number>()
		const completedCalls = new Set<string>()

		for (const event of [...(entry.events || [])].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))) {
			if (!event.agentName || !event.callId || !event.toolName) continue
			const key = `${event.agentName}:${event.callId}`
			const eventAt = Date.parse(event.timestamp)
			if (!Number.isFinite(eventAt)) continue
			if (event.kind === "tool.started") {
				startsByCall.set(key, eventAt)
			} else if (event.kind === "tool.completed") {
				const durationMs = Math.max(1, event.durationMs ?? 40)
				const startAt = startsByCall.get(key) ?? eventAt - durationMs
				out.push({
					id: `tool-${key}`,
					label: event.toolName,
					agentName: event.agentName,
					kind: "tool",
					startOffsetMs: Math.max(0, startAt - baseMs),
					durationMs,
					status: event.status || "complete",
				})
				completedCalls.add(key)
			}
		}

		for (const agent of agents) {
			const agentStart = Math.max(0, (agent.startedAt || baseMs) - baseMs)
			const agentEnd = agent.finishedAt
				? Math.max(agentStart + 80, agent.finishedAt - baseMs)
				: agentStart + 300
			out.push({
				id: `agent-${agent.name}`,
				label: agent.name,
				agentName: agent.name,
				kind: "agent",
				startOffsetMs: agentStart,
				durationMs: Math.max(80, agentEnd - agentStart),
				status: agent.status,
			})

			let fallbackCursor = agentStart
			for (const tool of Object.values(agent.tools || {})) {
				const key = `${agent.name}:${tool.callId}`
				if (!completedCalls.has(key)) {
					const durationMs = Math.max(1, tool.durationMs ?? 40)
					out.push({
						id: `tool-${key}`,
						label: tool.toolName,
						agentName: agent.name,
						kind: "tool",
						startOffsetMs: fallbackCursor,
						durationMs,
						status: tool.status,
					})
					fallbackCursor += durationMs
				}
			}
		}

		if (entry.pending) {
			const breakpointAt = Date.parse(entry.pending.createdAt)
			out.push({
				id: `bp-${entry.pending.caseId}`,
				label: `Human review · ${entry.pending.riskLabel}`,
				agentName: "AuditorAgent",
				kind: "breakpoint",
				startOffsetMs: Number.isFinite(breakpointAt) ? Math.max(0, breakpointAt - baseMs) : 0,
				durationMs: 250,
				status: "paused",
			})
		}

		const lastEventOffset = Math.max(0, ...(entry.events || []).map((event) => Date.parse(event.timestamp) - baseMs).filter(Number.isFinite))
		const maxEnd = Math.max(500, lastEventOffset, ...out.map((span) => span.startOffsetMs + span.durationMs))
		return { spans: out, totalDurationMs: maxEnd }
	}, [entry])

	if (spans.length === 0) {
		return (
			<div className="flex min-h-[420px] items-center justify-center rounded-xl border border-dashed border-[var(--console-line-strong)] bg-[var(--console-panel)] p-6 text-center text-sm text-[var(--console-muted)]">
				<div>
					<Layers3 className="mx-auto mb-3 h-6 w-6 text-[var(--console-accent)]" />
					<p className="font-semibold text-[var(--console-ink)]">No execution spans recorded yet</p>
					<p className="mt-1">Trace details will appear here when this case runs.</p>
				</div>
			</div>
		)
	}

	const agents = Object.values(entry.agents || {})
	const timelineEnd = Math.max(1, totalDurationMs)

	return (
		<section className="flex h-full min-h-[360px] flex-col gap-4" aria-label="Execution waterfall">
			<header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-2.5">
					<span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--console-accent-line)] bg-[var(--console-accent-soft)] text-[var(--console-accent)]">
						<Layers3 className="h-4 w-4" />
					</span>
					<div>
						<h3 className="text-sm font-bold tracking-wide text-[var(--console-ink)]">Execution timeline</h3>
						<p className="mt-0.5 text-[11px] text-[var(--console-muted)]">Agents and tools positioned by recorded start time and duration</p>
					</div>
				</div>
				<Badge variant="neutral" className="gap-1.5 rounded-lg px-3 py-1.5 font-mono text-[11px]">
					<Clock3 className="h-3.5 w-3.5" />
					{formatDuration(totalDurationMs)} total <span className="text-[#536b74]">·</span> {spans.length} spans
				</Badge>
			</header>

			<div
				ref={timelineRef}
				className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[var(--console-line)] bg-[var(--console-panel)] shadow-sm"
			>
				<div className="grid shrink-0 grid-cols-[minmax(170px,0.9fr)_minmax(220px,1.5fr)_72px] items-end gap-3 border-b border-[var(--console-line)] bg-[var(--console-panel-2)] px-4 pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--console-muted)]">
					<div>Agent / operation</div>
					<div className="relative h-7 border-b border-[#32454d]">
						{AXIS_TICKS.map((tick) => (
							<span key={tick} className="absolute bottom-1 -translate-x-1/2 font-mono text-[9px] tracking-normal text-[#81949a]" style={{ left: `${tick}%` }}>
												{formatDuration((timelineEnd * tick) / 100)}
							</span>
						))}
					</div>
					<div className="text-right">Duration</div>
				</div>

				<div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
					<div className="space-y-1">
						{spans.map((span, index) => {
							const leftPct = Math.min(99.5, (span.startOffsetMs / timelineEnd) * 100)
							const widthPct = Math.max(span.kind === "tool" ? 0.35 : 1.2, Math.min(100 - leftPct, (span.durationMs / timelineEnd) * 100))
							const color = span.kind === "breakpoint" ? "#f59e0b" : LANE_COLOR[span.agentName] || "#62e1c3"
							const agent = agents.find((item) => item.name === span.agentName)
							const isAgent = span.kind === "agent"
							const isHovered = hoveredSpan?.span.id === span.id
							return (
								<div
									key={span.id}
									onMouseMove={(e) => {
										const rect = timelineRef.current?.getBoundingClientRect()
										if (!rect) return
										setHoveredSpan({
											span,
											x: e.clientX - rect.left,
											y: e.clientY - rect.top,
											width: rect.width,
											height: rect.height,
										})
									}}
									onMouseLeave={() => setHoveredSpan(null)}
									className={`group grid min-h-11 grid-cols-[minmax(170px,0.9fr)_minmax(220px,1.5fr)_72px] items-center gap-3 rounded-lg px-2 transition-colors ${
										isHovered
											? "bg-[var(--console-panel-2)] ring-1 ring-[var(--console-line-strong)]"
											: index % 2 === 0
												? "bg-[var(--console-inset)]"
												: "bg-transparent"
									} hover:bg-[var(--console-panel-2)]`}
								>
									<div className="flex min-w-0 items-center gap-2.5">
										<span className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/10" style={{ backgroundColor: color }} />
										<span className={`min-w-0 truncate ${isAgent ? "text-xs font-semibold text-[var(--console-ink)]" : "pl-4 font-mono text-[11px] text-[var(--console-muted)]"}`}>
											{isAgent ? span.label : `↳ ${span.label}`}
										</span>
										{isAgent && <span className="shrink-0 rounded-full border border-[var(--console-line-strong)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[var(--console-muted)]">{span.status}</span>}
									</div>
									<div className="relative h-5 overflow-hidden rounded-md bg-[var(--console-inset)] ring-1 ring-inset ring-[var(--console-line)]">
										{AXIS_TICKS.map((tick) => <span aria-hidden="true" key={tick} className="absolute inset-y-0 w-px bg-[var(--console-line-strong)] opacity-40" style={{ left: `${tick}%` }} />)}
										<div className="absolute inset-y-0.5 rounded-[4px] shadow-[0_0_10px_var(--span-glow)]" style={{ left: `${leftPct}%`, width: `${widthPct}%`, backgroundColor: color, opacity: isAgent ? 0.82 : 0.95, ["--span-glow" as string]: `${color}55` }} />
									</div>
									<div className="text-right font-mono text-[10.5px] tabular-nums text-[var(--console-muted)]" title={agent ? `${agent.name} execution` : span.status}>{formatDuration(span.durationMs)}</div>
								</div>
							)
						})}
					</div>
				</div>

				{hoveredSpan && (
					<div
						className="pointer-events-none absolute z-30 min-w-[230px] rounded-xl border border-[var(--console-line-strong)] bg-[var(--console-panel)]/95 p-3 text-[11px] text-[var(--console-ink)] shadow-xl backdrop-blur-md"
						style={{
							left: hoveredSpan.x > hoveredSpan.width * 0.58 ? undefined : Math.min(Math.max(8, hoveredSpan.x + 14), Math.max(8, hoveredSpan.width - 240)),
							right: hoveredSpan.x > hoveredSpan.width * 0.58 ? Math.max(8, hoveredSpan.width - hoveredSpan.x + 14) : undefined,
							top: hoveredSpan.y > hoveredSpan.height * 0.58 ? undefined : Math.max(8, hoveredSpan.y + 12),
							bottom: hoveredSpan.y > hoveredSpan.height * 0.58 ? Math.max(8, hoveredSpan.height - hoveredSpan.y + 12) : undefined,
						}}
					>
						<div className="mb-1 flex items-center justify-between gap-2 border-b border-[var(--console-line)] pb-1">
							<span className="font-mono font-bold text-[var(--console-ink)]">{hoveredSpan.span.label}</span>
							<span className="rounded bg-[var(--console-inset)] px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-[var(--console-accent)]">
								{hoveredSpan.span.status}
							</span>
						</div>
						<div className="space-y-0.5 text-[10.5px]">
							<div className="flex justify-between gap-3">
								<span className="text-[var(--console-muted)]">Agent Lane</span>
								<span className="font-mono font-semibold">{hoveredSpan.span.agentName}</span>
							</div>
							<div className="flex justify-between gap-3">
								<span className="text-[var(--console-muted)]">Start Offset</span>
								<span className="font-mono font-semibold tabular-nums">+{formatDuration(hoveredSpan.span.startOffsetMs)}</span>
							</div>
							<div className="flex justify-between gap-3">
								<span className="text-[var(--console-muted)]">Duration</span>
								<span className="font-mono font-semibold tabular-nums text-[var(--console-accent)]">
									{formatDuration(hoveredSpan.span.durationMs)} ({Math.max(1, Math.round((hoveredSpan.span.durationMs / timelineEnd) * 100))}%)
								</span>
							</div>
						</div>
					</div>
				)}

				<footer className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--console-line)] bg-[var(--console-panel-2)] px-4 py-2.5">
					<span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--console-muted)]">Agents</span>
					{agents.map((agent) => (
						<span key={agent.name} className="inline-flex items-center gap-1.5 text-[10px] text-[var(--console-muted)]">
							<span className="h-2 w-2 rounded-full" style={{ backgroundColor: LANE_COLOR[agent.name] || "#62e1c3" }} />
							{agent.name.replace("Agent", "")}
						</span>
					))}
					<span className="ml-auto text-[10px] text-[var(--console-muted)]">Hover a bar for its start and duration</span>
				</footer>
			</div>
		</section>
	)
}
