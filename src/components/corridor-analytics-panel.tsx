"use client"

import { useMemo, useRef, useState } from "react"
import { Activity, ArrowUpRight, Cpu, Lock, PieChart, ShieldCheck, TrendingUp } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import type { AuditStatus, AuditVerdict } from "@/core/types"
import {
	buildLeakBreakdownModel,
	buildSmoothSvgPath,
	buildTrendModel,
	formatCorridorPair,
	type BreakdownMode,
	type TrendMetric,
	type TrendMode,
	type TrendPoint,
} from "./corridor-analytics-model"
import { type CaseStreamEntry, fmtClientMoney, type ProviderStatus, type QueueStats, verdictBadgeVariant, verdictStatusLabel } from "./corridor-types"

interface CorridorAnalyticsPanelProps {
	verdicts: AuditVerdict[]
	casesMap: Record<string, CaseStreamEntry>
	provider: ProviderStatus | null
	queueStats: QueueStats
	onSelectCase: (caseId: string) => void
}

const AGENT_COLORS: Record<string, string> = {
	TermsAgent: "#0ea5e9",
	FxBenchmarkAgent: "#f59e0b",
	WireDetectiveAgent: "#10b981",
	DuplicateAnomalyAgent: "#f43f5e",
	AuditorAgent: "#8b5cf6",
}

const AGENT_DESCRIPTIONS: Record<string, string> = {
	TermsAgent: "Checks invoice line items, IBAN Mod-97 / BIC, withholding tax, & fee bearer clauses",
	FxBenchmarkAgent: "Fetches official ECB rates & measures bank/platform FX spread in basis points",
	WireDetectiveAgent: "Parses MT103/CAMT.053/CSV wires, detects :71G: lifting fees, & matches orphans",
	DuplicateAnomalyAgent: "Screens for duplicate wires, split payments, & beneficiary account changes",
	AuditorAgent: "Plans delegation, verifies integer minor-unit conservation, & enforces review gates",
}

function statusToneColor(status: AuditStatus): string {
	switch (status) {
		case "CLEAN":
			return "var(--console-ok)"
		case "VARIANCE_DETECTED":
		case "DUPLICATE_WIRE":
			return "var(--console-rose)"
		case "EVIDENCE_INCOMPLETE":
			return "var(--console-faint)"
		default:
			return "var(--console-amber)"
	}
}

interface PointerTooltipState<T> {
	x: number
	y: number
	width: number
	height: number
	data: T
}

function useContainerTooltip<T>() {
	const containerRef = useRef<HTMLDivElement | null>(null)
	const [tip, setTip] = useState<PointerTooltipState<T> | null>(null)

	function updateTip(clientX: number, clientY: number, data: T) {
		const el = containerRef.current
		if (!el) return
		const rect = el.getBoundingClientRect()
		setTip({
			x: Math.max(0, Math.min(rect.width, clientX - rect.left)),
			y: Math.max(0, Math.min(rect.height, clientY - rect.top)),
			width: rect.width,
			height: rect.height,
			data,
		})
	}

	function clearTip() {
		setTip(null)
	}

	return { containerRef, tip, updateTip, clearTip }
}

function FloatingTipShell({
	tip,
	children,
	minWidth = 220,
}: {
	tip: PointerTooltipState<unknown> | null
	children: React.ReactNode
	minWidth?: number
}) {
	if (!tip) return null
	const flipX = tip.x > tip.width * 0.56
	const flipY = tip.y > tip.height * 0.58
	const left = flipX ? undefined : Math.min(Math.max(8, tip.x + 14), Math.max(8, tip.width - minWidth - 8))
	const right = flipX ? Math.max(8, tip.width - tip.x + 14) : undefined
	const top = flipY ? undefined : Math.max(8, tip.y + 12)
	const bottom = flipY ? Math.max(8, tip.height - tip.y + 12) : undefined

	return (
		<div
			className="pointer-events-none absolute z-30 rounded-xl border border-[var(--console-line-strong)] bg-[var(--console-panel)]/95 p-3 text-[11px] text-[var(--console-ink)] shadow-xl backdrop-blur-md"
			style={{ left, right, top, bottom, minWidth }}
		>
			{children}
		</div>
	)
}

export function CorridorAnalyticsPanel({
	verdicts,
	casesMap,
	provider,
	queueStats,
	onSelectCase,
}: CorridorAnalyticsPanelProps) {
	const [trendMetric, setTrendMetric] = useState<TrendMetric>("leakBps")
	const [trendMode, setTrendMode] = useState<TrendMode>("area")
	const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null)
	const [breakdownMode, setBreakdownMode] = useState<BreakdownMode>("bar")
	const [hoveredSegment, setHoveredSegment] = useState<string | null>(null)
	const [hoveredAgent, setHoveredAgent] = useState<string | null>(null)
	const [hoveredHeatId, setHoveredHeatId] = useState<string | null>(null)

	const trendPlotRef = useRef<HTMLDivElement | null>(null)
	const [trendCursor, setTrendCursor] = useState<{ x: number; y: number; width: number; height: number } | null>(null)

	const breakdownTip = useContainerTooltip<{ key: string }>()
	const agentTip = useContainerTooltip<{ name: string }>()
	const heatTip = useContainerTooltip<AuditVerdict>()
	const trustTip = useContainerTooltip<{ title: string; detail: string; metric: string }>()

	const evidenceBacked = useMemo(
		() => verdicts.filter((v) => v.status !== "EVIDENCE_INCOMPLETE"),
		[verdicts],
	)

	const leakSegments = useMemo(() => buildLeakBreakdownModel(evidenceBacked), [evidenceBacked])
	const trendModel = useMemo(() => buildTrendModel(verdicts, trendMetric), [verdicts, trendMetric])

	const agentStats = useMemo(() => {
		const counts: Record<string, { calls: number; totalMs: number }> = {
			TermsAgent: { calls: 0, totalMs: 0 },
			FxBenchmarkAgent: { calls: 0, totalMs: 0 },
			WireDetectiveAgent: { calls: 0, totalMs: 0 },
			DuplicateAnomalyAgent: { calls: 0, totalMs: 0 },
			AuditorAgent: { calls: 0, totalMs: 0 },
		}
		let totalCalls = 0
		for (const entry of Object.values(casesMap)) {
			for (const agent of Object.values(entry.agents || {})) {
				const bucket = counts[agent.name]
				if (!bucket) continue
				for (const tool of Object.values(agent.tools || {})) {
					bucket.calls += 1
					bucket.totalMs += tool.durationMs ?? 0
					totalCalls += 1
				}
			}
		}
		const rows = Object.entries(counts).map(([name, stat]) => ({
			name,
			calls: stat.calls,
			totalMs: Math.round(stat.totalMs),
			avgMs: stat.calls > 0 ? Math.round(stat.totalMs / stat.calls) : 0,
			pct: totalCalls > 0 ? Math.round((stat.calls / totalCalls) * 100) : 0,
			color: AGENT_COLORS[name] || "#14b8a6",
			description: AGENT_DESCRIPTIONS[name] || "",
		}))
		return { totalCalls, rows }
	}, [casesMap])

	const trustMetrics = useMemo(() => {
		const total = verdicts.length
		const backed = evidenceBacked.length
		const zeroDrift = evidenceBacked.filter((v) => v.numbers.unexplainedVarianceMinor === 0).length
		const cited = verdicts.filter((v) => v.sourceRefs.length > 0).length
		return {
			zeroDriftPct: backed > 0 ? Math.round((zeroDrift / backed) * 100) : 100,
			evidenceBackedPct: total > 0 ? Math.round((backed / total) * 100) : 0,
			citedPct: total > 0 ? Math.round((cited / total) * 100) : 100,
			total,
			backed,
			zeroDrift,
			cited,
		}
	}, [verdicts, evidenceBacked])

	// Geometry in normalized SVG space (1000 x 220) paired with CSS % overlays for circular nodes
	const chartGeometry = useMemo(() => {
		const pts = trendModel.points
		const count = pts.length
		if (count === 0) return { nodes: [] as Array<{ xPct: number; yPct: number; pt: TrendPoint; idx: number }>, lineD: "", areaD: "" }
		const padX = count === 1 ? 50 : 4
		const usableW = 100 - padX * 2
		const nodes = pts.map((pt, idx) => {
			const xPct = count === 1 ? 50 : padX + (idx / (count - 1)) * usableW
			const ratio = trendModel.maxScale > 0 ? Math.min(1, Math.max(0, pt.value / trendModel.maxScale)) : 0
			const yPct = 100 - ratio * 100
			return { xPct, yPct, pt, idx }
		})
		const svgCoords = nodes.map((n) => ({
			x: n.xPct * 10,
			y: (n.yPct / 100) * 220,
		}))
		const lineD = buildSmoothSvgPath(svgCoords, 0, 220)
		const first = svgCoords[0]
		const last = svgCoords[svgCoords.length - 1]
		const areaD = count >= 2 ? `${lineD} L ${last.x.toFixed(2)} 220 L ${first.x.toFixed(2)} 220 Z` : ""
		return { nodes, lineD, areaD }
	}, [trendModel])

	// Donut SVG geometry (crisp 140px ring with active arc expansion)
	const donutPaths = useMemo(() => {
		const nonZero = leakSegments.items.filter((i) => i.minor > 0)
		if (nonZero.length === 0 || leakSegments.total === 0) return []
		const radius = 44
		const circumference = 2 * Math.PI * radius
		let offset = 0
		return nonZero.map((item) => {
			const len = (item.minor / leakSegments.total) * circumference
			const seg = { ...item, len, offset, circumference }
			offset += len
			return seg
		})
	}, [leakSegments])

	function handleTrendPointerMove(e: React.MouseEvent<HTMLDivElement>) {
		const el = trendPlotRef.current
		if (!el || chartGeometry.nodes.length === 0) return
		const rect = el.getBoundingClientRect()
		const relX = Math.max(0, Math.min(rect.width, e.clientX - rect.left))
		const relY = Math.max(0, Math.min(rect.height, e.clientY - rect.top))
		setTrendCursor({ x: relX, y: relY, width: rect.width, height: rect.height })

		const pointerPct = rect.width > 0 ? (relX / rect.width) * 100 : 50
		let nearestIdx = 0
		let bestDist = Infinity
		for (const node of chartGeometry.nodes) {
			const d = Math.abs(node.xPct - pointerPct)
			if (d < bestDist) {
				bestDist = d
				nearestIdx = node.idx
			}
		}
		setHoveredTrendIdx(nearestIdx)
	}

	function handleTrendPlotClick() {
		if (hoveredTrendIdx === null) return
		const pt = trendModel.points[hoveredTrendIdx]
		if (pt) onSelectCase(pt.caseId)
	}

	const activeTrendNode = hoveredTrendIdx !== null ? chartGeometry.nodes[hoveredTrendIdx] ?? null : null
	const activeBreakdownSeg = hoveredSegment ? leakSegments.items.find((s) => s.key === hoveredSegment) ?? null : null
	const activeAgentStat = hoveredAgent ? agentStats.rows.find((a) => a.name === hoveredAgent) ?? null : null

	const avgLineTopPct = 100 - trendModel.avgRatio * 100

	return (
		<div className="space-y-4">
			{/* Row 1: Institutional Corridor Trend + Cost & Leak Breakdown */}
			<div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
				{/* Interactive Trend Chart */}
				<Card className="p-4 xl:col-span-7">
					<div className="mb-3 flex flex-wrap items-start justify-between gap-2">
						<div>
							<div className="flex flex-wrap items-center gap-2">
								<TrendingUp className="h-4 w-4 text-[var(--console-accent)]" />
								<span className="text-xs font-bold uppercase tracking-wider text-[var(--console-ink)]">
									Corridor Leak &amp; Volume Trend
								</span>
								<Badge variant="ok" className="font-mono text-[10px]">
									Real-Time
								</Badge>
							</div>
							<div className="mt-0.5 text-[11px] text-[var(--console-muted)]">
								{trendModel.unitLabel} across {trendModel.points.length} case{trendModel.points.length === 1 ? "" : "s"} · Hover anywhere to inspect
							</div>
						</div>

						<div className="flex flex-wrap items-center gap-1.5">
							<div className="flex rounded-lg border border-[var(--console-line)] bg-[var(--console-inset)] p-0.5 text-[11px]">
								{(
									[
										{ id: "leakBps", label: "Leak bps" },
										{ id: "fxBps", label: "FX bps" },
										{ id: "feesMinor", label: "Fees" },
										{ id: "settled", label: "Volume" },
									] as const
								).map((m) => (
									<button
										key={m.id}
										type="button"
										onClick={() => setTrendMetric(m.id)}
										className={cn(
											"rounded-md px-2 py-1 font-semibold transition-colors",
											trendMetric === m.id
												? "bg-[var(--console-panel)] text-[var(--console-accent)] shadow-sm"
												: "text-[var(--console-muted)] hover:text-[var(--console-ink)]",
										)}
									>
										{m.label}
									</button>
								))}
							</div>
							<div className="flex rounded-lg border border-[var(--console-line)] bg-[var(--console-inset)] p-0.5 text-[11px]">
								{(["area", "line", "bar"] as const).map((mode) => (
									<button
										key={mode}
										type="button"
										onClick={() => setTrendMode(mode)}
										className={cn(
											"rounded-md px-2 py-1 capitalize font-semibold transition-colors",
											trendMode === mode
												? "bg-[var(--console-panel)] text-[var(--console-ink)] shadow-sm"
												: "text-[var(--console-muted)] hover:text-[var(--console-ink)]",
										)}
									>
										{mode}
									</button>
								))}
							</div>
						</div>
					</div>

					{/* Summary Benchmark Strip */}
					{trendModel.points.length > 0 && (
						<div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
							<div className="rounded-lg border border-[var(--console-line)] bg-[var(--console-panel-2)] px-2.5 py-1.5">
								<div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--console-faint)]">Peak</div>
								<div className="font-mono text-xs font-bold tabular text-[var(--console-ink)]">{trendModel.peakLabel}</div>
							</div>
							<div className="rounded-lg border border-[var(--console-line)] bg-[var(--console-panel-2)] px-2.5 py-1.5">
								<div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--console-faint)]">Mean Avg</div>
								<div className="font-mono text-xs font-bold tabular text-[var(--console-accent)]">{trendModel.avgLabel}</div>
							</div>
							<div className="rounded-lg border border-[var(--console-line)] bg-[var(--console-panel-2)] px-2.5 py-1.5">
								<div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--console-faint)]">Latest Case</div>
								<div className="font-mono text-xs font-bold tabular text-[var(--console-ink)]">{trendModel.latestLabel}</div>
							</div>
							<div className="rounded-lg border border-[var(--console-line)] bg-[var(--console-panel-2)] px-2.5 py-1.5">
								<div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--console-faint)]">Flagged Cases</div>
								<div className="font-mono text-xs font-bold tabular text-[var(--console-amber)]">
									{trendModel.points.filter((p) => p.status !== "CLEAN" && p.status !== "EVIDENCE_INCOMPLETE").length} / {trendModel.points.length}
								</div>
							</div>
						</div>
					)}

					{trendModel.points.length === 0 ? (
						<div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-[var(--console-line)] bg-[var(--console-inset)] text-xs text-[var(--console-muted)]">
							Upload or stream a case to view live corridor trends.
						</div>
					) : (
						<div className="rounded-xl border border-[var(--console-line)] bg-[var(--console-inset)] px-3 pb-2.5 pt-3">
							{/* Y-Axis + Edge-to-Edge Responsive Chart Area */}
							<div className="flex items-stretch gap-2.5">
								{/* Y-Axis Ticks */}
								<div className="relative h-52 w-14 shrink-0 select-none">
									{[...trendModel.yTicks].reverse().map((tick) => (
										<div
											key={tick.label}
											className="absolute right-0 -translate-y-1/2 font-mono text-[10px] tabular text-[var(--console-faint)]"
											style={{ top: `${(1 - tick.ratio) * 100}%` }}
										>
											{tick.label}
										</div>
									))}
								</div>

								{/* Plot Canvas */}
								<div
									ref={trendPlotRef}
									onMouseMove={handleTrendPointerMove}
									onMouseLeave={() => {
										setHoveredTrendIdx(null)
										setTrendCursor(null)
									}}
									onClick={handleTrendPlotClick}
									className="relative h-52 flex-1 cursor-crosshair select-none"
								>
									{/* Full-bleed SVG layer */}
									<svg
										viewBox="0 0 1000 220"
										preserveAspectRatio="none"
										className="h-full w-full overflow-visible"
									>
										<defs>
											<linearGradient id="corridorAreaGrad" x1="0" y1="0" x2="0" y2="1">
												<stop offset="0%" stopColor="var(--console-accent)" stopOpacity="0.28" />
												<stop offset="70%" stopColor="var(--console-accent)" stopOpacity="0.06" />
												<stop offset="100%" stopColor="var(--console-accent)" stopOpacity="0.0" />
											</linearGradient>
											<linearGradient id="corridorBarGrad" x1="0" y1="0" x2="0" y2="1">
												<stop offset="0%" stopColor="var(--console-accent)" stopOpacity="0.92" />
												<stop offset="100%" stopColor="var(--console-accent)" stopOpacity="0.35" />
											</linearGradient>
										</defs>

										{/* Horizontal gridlines matching Y ticks */}
										{trendModel.yTicks.map((tick) => {
											const y = (1 - tick.ratio) * 220
											return (
												<line
													key={tick.label}
													x1={0}
													x2={1000}
													y1={y}
													y2={y}
													stroke="var(--console-line)"
													strokeWidth={tick.ratio === 0 ? 1.2 : 1}
													strokeDasharray={tick.ratio === 0 ? undefined : "4 4"}
													vectorEffect="non-scaling-stroke"
												/>
											)
										})}

										{/* Single-point subtle level band */}
										{trendModel.points.length === 1 && chartGeometry.nodes[0] && (
											<line
												x1={0}
												x2={1000}
												y1={(chartGeometry.nodes[0].yPct / 100) * 220}
												y2={(chartGeometry.nodes[0].yPct / 100) * 220}
												stroke="var(--console-accent)"
												strokeOpacity={0.35}
												strokeWidth={1.5}
												vectorEffect="non-scaling-stroke"
											/>
										)}

										{/* Smooth Area + Line */}
										{trendMode !== "bar" && trendModel.points.length >= 2 && (
											<>
												{trendMode === "area" && (
													<path d={chartGeometry.areaD} fill="url(#corridorAreaGrad)" />
												)}
												<path
													d={chartGeometry.lineD}
													fill="none"
													stroke="var(--console-accent)"
													strokeWidth={2.5}
													strokeLinecap="round"
													strokeLinejoin="round"
													vectorEffect="non-scaling-stroke"
												/>
											</>
										)}
									</svg>

									{/* Average Benchmark Reference Line */}
									{trendModel.points.length >= 2 && (
										<div
											className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--console-amber)]/65"
											style={{ top: `${avgLineTopPct}%` }}
										>
											<span className="absolute -top-2.5 right-1 rounded bg-[var(--console-panel)]/90 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[var(--console-amber)] ring-1 ring-[var(--console-line)]">
												AVG {trendModel.avgLabel}
											</span>
										</div>
									)}

									{/* Crisp Bar Layer (HTML % columns so rounded corners never stretch in SVG) */}
									{trendMode === "bar" && (
										<div className="pointer-events-none absolute inset-0">
											{chartGeometry.nodes.map((node) => {
												const heightPct = Math.max(3, 100 - node.yPct)
												const slotPct = Math.min(11, Math.max(3.5, 68 / Math.max(chartGeometry.nodes.length, 1)))
												const isActive = hoveredTrendIdx === node.idx
												const tone = statusToneColor(node.pt.status)
												return (
													<div
														key={node.pt.caseId}
														className="absolute bottom-0 -translate-x-1/2 rounded-t-md transition-all duration-150"
														style={{
															left: `${node.xPct}%`,
															width: `${slotPct}%`,
															height: `${heightPct}%`,
															background: `linear-gradient(180deg, ${tone} 0%, transparent 140%)`,
															opacity: hoveredTrendIdx === null ? 0.85 : isActive ? 1 : 0.42,
															boxShadow: isActive ? `0 0 18px ${tone}` : undefined,
														}}
													/>
												)
											})}
										</div>
									)}

									{/* Active Crosshair Lines (Vertical + Horizontal) */}
									{activeTrendNode && (
										<>
											<div
												className="pointer-events-none absolute inset-y-0 w-px border-l border-dashed border-[var(--console-accent)]/75"
												style={{ left: `${activeTrendNode.xPct}%` }}
											/>
											<div
												className="pointer-events-none absolute inset-x-0 h-px border-t border-dashed border-[var(--console-line-strong)]"
												style={{ top: `${activeTrendNode.yPct}%` }}
											/>
										</>
									)}

									{/* Crisp Circular Data Point Nodes (HTML overlays stay round at any width) */}
									{trendMode !== "bar" &&
										chartGeometry.nodes.map((node) => {
											const isActive = hoveredTrendIdx === node.idx
											const tone = statusToneColor(node.pt.status)
											return (
												<div
													key={node.pt.caseId}
													className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-100"
													style={{
														left: `${node.xPct}%`,
														top: `${node.yPct}%`,
														transform: `translate(-50%, -50%) scale(${isActive ? 1.25 : 1})`,
													}}
												>
													{isActive && (
														<span
															className="absolute -inset-2 rounded-full opacity-25"
															style={{ backgroundColor: tone }}
														/>
													)}
													<span
														className="relative block h-3 w-3 rounded-full border-2 border-[var(--console-panel)] shadow-sm"
														style={{ backgroundColor: tone }}
													/>
												</div>
											)
										})}

									{/* Value Tag Pills Above Active Node (or when <= 6 cases for immediate scannability) */}
									{trendModel.points.length <= 6 &&
										chartGeometry.nodes.map((node) => {
											const isActive = hoveredTrendIdx === node.idx
											return (
												<div
													key={`val-${node.pt.caseId}`}
													className={cn(
														"pointer-events-none absolute -translate-x-1/2 -translate-y-6 rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tabular transition-opacity",
														isActive
															? "bg-[var(--console-panel)] text-[var(--console-ink)] ring-1 ring-[var(--console-accent-line)] shadow-sm"
															: "bg-[var(--console-panel)]/75 text-[var(--console-muted)]",
													)}
													style={{
														left: `${node.xPct}%`,
														top: `${Math.max(12, node.yPct)}%`,
													}}
												>
													{node.pt.value > 0 && (trendMetric === "leakBps" || trendMetric === "fxBps")
														? `${Math.round(node.pt.value)} bps`
														: node.pt.formattedValue}
												</div>
											)
										})}

									{/* Cursor-Following Floating Fintech Tooltip */}
									{activeTrendNode && trendCursor && (
										<FloatingTipShell
											minWidth={268}
											tip={{
												x: trendCursor.x,
												y: trendCursor.y,
												width: trendCursor.width,
												height: trendCursor.height,
												data: activeTrendNode.pt,
											}}
										>
											<div className="mb-2 flex items-center justify-between gap-2 border-b border-[var(--console-line)] pb-1.5">
												<div>
													<div className="font-mono text-xs font-bold text-[var(--console-ink)]">
														{activeTrendNode.pt.caseId}
													</div>
													<div className="font-mono text-[10px] text-[var(--console-muted)]">
														{activeTrendNode.pt.corridor} · {activeTrendNode.pt.dateLabel} {activeTrendNode.pt.timeLabel}
													</div>
												</div>
												<Badge variant={verdictBadgeVariant(activeTrendNode.pt.status)} className="text-[9.5px]">
													{activeTrendNode.pt.statusLabel}
												</Badge>
											</div>

											<div className="mb-2 flex items-baseline justify-between rounded-lg bg-[var(--console-inset)] px-2.5 py-1.5">
												<span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--console-muted)]">
													{trendModel.metric === "leakBps"
														? "Total Leak"
														: trendModel.metric === "fxBps"
															? "FX Spread"
															: trendModel.metric === "feesMinor"
																? "Fees + Recover"
																: "Net Settled"}
												</span>
												<span className="font-mono text-xs font-extrabold tabular text-[var(--console-accent)]">
													{activeTrendNode.pt.formattedValue}
												</span>
											</div>

											<div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px]">
												<div className="flex justify-between gap-1">
													<span className="text-[var(--console-muted)]">Invoiced</span>
													<span className="font-mono font-semibold tabular">{activeTrendNode.pt.invoicedFormatted}</span>
												</div>
												<div className="flex justify-between gap-1">
													<span className="text-[var(--console-muted)]">Settled</span>
													<span className="font-mono font-semibold tabular">{activeTrendNode.pt.settledFormatted}</span>
												</div>
												<div className="flex justify-between gap-1">
													<span className="text-[var(--console-muted)]">FX Δ</span>
													<span className="font-mono font-semibold tabular text-[var(--console-amber)]">
														{activeTrendNode.pt.fxFormatted}
													</span>
												</div>
												<div className="flex justify-between gap-1">
													<span className="text-[var(--console-muted)]">Fees</span>
													<span className="font-mono font-semibold tabular">{activeTrendNode.pt.feesFormatted}</span>
												</div>
												<div className="flex justify-between gap-1">
													<span className="text-[var(--console-muted)]">Recover OUR</span>
													<span className="font-mono font-semibold tabular text-[var(--console-ok)]">
														{activeTrendNode.pt.recoverableFormatted}
													</span>
												</div>
												<div className="flex justify-between gap-1">
													<span className="text-[var(--console-muted)]">Variance</span>
													<span className="font-mono font-semibold tabular">{activeTrendNode.pt.varianceFormatted}</span>
												</div>
											</div>

											<div className="mt-2 flex items-center justify-between border-t border-[var(--console-line)] pt-1.5 text-[10px] text-[var(--console-muted)]">
												<span>{activeTrendNode.pt.citationsCount} SourceRef citations</span>
												<span className="inline-flex items-center gap-0.5 font-semibold text-[var(--console-accent)]">
													Click to inspect <ArrowUpRight className="h-3 w-3" />
												</span>
											</div>
										</FloatingTipShell>
									)}
								</div>
							</div>

							{/* X-Axis Labels Aligned to Data Nodes */}
							<div className="mt-2 flex items-start gap-2.5 border-t border-[var(--console-line)] pt-2">
								<div className="w-14 shrink-0 text-right font-mono text-[9.5px] uppercase tracking-wider text-[var(--console-faint)]">
									Case
								</div>
								<div className="relative h-8 flex-1 overflow-hidden">
									{chartGeometry.nodes.map((node, i) => {
										// Skip every second label when dense (> 8 cases) so X-axis stays crisp
										const showLabel =
											chartGeometry.nodes.length <= 8 ||
											i === 0 ||
											i === chartGeometry.nodes.length - 1 ||
											i % 2 === 0 ||
											hoveredTrendIdx === node.idx
										if (!showLabel) return null
										const isActive = hoveredTrendIdx === node.idx
										return (
											<button
												key={`x-${node.pt.caseId}`}
												type="button"
												onClick={() => onSelectCase(node.pt.caseId)}
												className={cn(
													"absolute top-0 -translate-x-1/2 rounded px-1 text-center transition-colors",
													isActive
														? "bg-[var(--console-accent-soft)] text-[var(--console-accent)]"
														: "text-[var(--console-muted)] hover:text-[var(--console-ink)]",
												)}
												style={{ left: `${node.xPct}%` }}
											>
												<div className="font-mono text-[10px] font-bold leading-tight whitespace-nowrap">
													{node.pt.shortLabel}
												</div>
												<div className="font-mono text-[9px] text-[var(--console-faint)] whitespace-nowrap">
													{node.pt.corridor} · {node.pt.dateLabel}
												</div>
											</button>
										)
									})}
								</div>
							</div>
						</div>
					)}
				</Card>

				{/* Cost & Leak Breakdown (Stacked / Donut + Mouse-Following Tooltip) */}
				<Card className="relative flex flex-col justify-between p-4 xl:col-span-5">
					<div ref={breakdownTip.containerRef} className="relative flex-1">
						<div className="mb-3 flex items-center justify-between gap-2">
							<div>
								<div className="flex items-center gap-2">
									<PieChart className="h-4 w-4 text-[var(--console-amber)]" />
									<span className="text-xs font-bold uppercase tracking-wider text-[var(--console-ink)]">
										Cost &amp; Leak Attribution
									</span>
								</div>
								<div className="mt-0.5 text-[11px] text-[var(--console-muted)]">
									Across {leakSegments.caseCount} evidence-backed case{leakSegments.caseCount === 1 ? "" : "s"}
								</div>
							</div>
							<div className="flex rounded-lg border border-[var(--console-line)] bg-[var(--console-inset)] p-0.5 text-[11px]">
								{(["bar", "donut"] as const).map((m) => (
									<button
										key={m}
										type="button"
										onClick={() => setBreakdownMode(m)}
										className={cn(
											"rounded-md px-2.5 py-0.5 font-semibold transition-colors",
											breakdownMode === m
												? "bg-[var(--console-panel)] text-[var(--console-ink)] shadow-sm"
												: "text-[var(--console-muted)] hover:text-[var(--console-ink)]",
										)}
									>
										{m === "bar" ? "Stacked" : "Donut"}
									</button>
								))}
							</div>
						</div>

						{breakdownMode === "bar" ? (
							<div className="mb-4 rounded-xl border border-[var(--console-line)] bg-[var(--console-inset)] p-3">
								<div className="mb-2 flex items-baseline justify-between">
									<span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--console-muted)]">
										Allocation Share
									</span>
									<span className="font-mono text-sm font-extrabold tabular text-[var(--console-ink)]">
										{leakSegments.totalFormatted}
									</span>
								</div>
								<div className="flex h-4 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--console-panel-2)] p-0.5 ring-1 ring-[var(--console-line)]">
									{leakSegments.total === 0 ? (
										<div className="h-full w-full rounded-full bg-[var(--console-line)]" />
									) : (
										leakSegments.items.map((seg) =>
											seg.minor > 0 ? (
												<div
													key={seg.key}
													style={{
														width: `${Math.max(4, seg.pct)}%`,
														backgroundColor: seg.color,
														opacity: hoveredSegment === null || hoveredSegment === seg.key ? 1 : 0.45,
													}}
													onMouseMove={(e) => {
														setHoveredSegment(seg.key)
														breakdownTip.updateTip(e.clientX, e.clientY, { key: seg.key })
													}}
													onMouseLeave={() => {
														setHoveredSegment(null)
														breakdownTip.clearTip()
													}}
													className="h-full cursor-pointer rounded-full transition-all duration-150"
												/>
											) : null,
										)
									)}
								</div>
							</div>
						) : (
							<div className="mb-3 flex items-center justify-center rounded-xl border border-[var(--console-line)] bg-[var(--console-inset)] py-2.5">
								<div className="relative flex h-36 w-36 items-center justify-center">
									<svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
										<circle cx="56" cy="56" r="44" fill="none" stroke="var(--console-line)" strokeWidth="14" />
										{donutPaths.map((seg) => {
											const active = hoveredSegment === seg.key
											return (
												<circle
													key={seg.key}
													cx="56"
													cy="56"
													r="44"
													fill="none"
													stroke={seg.color}
													strokeWidth={active ? 18 : 14}
													strokeOpacity={hoveredSegment === null || active ? 1 : 0.45}
													strokeDasharray={`${seg.len} ${seg.circumference}`}
													strokeDashoffset={-seg.offset}
													className="cursor-pointer transition-all duration-150"
													onMouseMove={(e) => {
														setHoveredSegment(seg.key)
														breakdownTip.updateTip(e.clientX, e.clientY, { key: seg.key })
													}}
													onMouseLeave={() => {
														setHoveredSegment(null)
														breakdownTip.clearTip()
													}}
												/>
											)
										})}
									</svg>
									<div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
										<span className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--console-faint)]">
											{activeBreakdownSeg ? `${activeBreakdownSeg.pct}% Share` : "Total Flags"}
										</span>
										<span className="font-mono text-xs font-extrabold tabular text-[var(--console-ink)]">
											{activeBreakdownSeg ? activeBreakdownSeg.formatted : leakSegments.totalFormatted}
										</span>
										{activeBreakdownSeg && (
											<span className="max-w-[78px] truncate text-[9.5px] text-[var(--console-muted)]">
												{activeBreakdownSeg.label}
											</span>
										)}
									</div>
								</div>
							</div>
						)}

						<div className="space-y-1.5">
							{leakSegments.items.map((seg) => {
								const active = hoveredSegment === seg.key
								return (
									<div
										key={seg.key}
										onMouseMove={(e) => {
											setHoveredSegment(seg.key)
											breakdownTip.updateTip(e.clientX, e.clientY, { key: seg.key })
										}}
										onMouseLeave={() => {
											setHoveredSegment(null)
											breakdownTip.clearTip()
										}}
										className={cn(
											"relative overflow-hidden rounded-lg border px-2.5 py-1.5 text-xs transition-colors",
											active
												? "border-[var(--console-line-strong)] bg-[var(--console-panel-2)]"
												: "border-transparent hover:bg-[var(--console-panel-2)]",
										)}
									>
										<div
											className="pointer-events-none absolute inset-y-0 left-0 opacity-10 transition-all"
											style={{ width: `${seg.pct}%`, backgroundColor: seg.color }}
										/>
										<div className="relative flex items-center justify-between">
											<div className="flex items-center gap-2">
												<span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: seg.color }} />
												<span className="font-medium text-[var(--console-ink)]">{seg.label}</span>
											</div>
											<div className="flex items-center gap-3 font-mono tabular">
												<span className="font-bold text-[var(--console-ink)]">{seg.formatted}</span>
												<span className="w-9 text-right text-[11px] text-[var(--console-muted)]">{seg.pct}%</span>
											</div>
										</div>
									</div>
								)
							})}
						</div>

						{activeBreakdownSeg && breakdownTip.tip && (
							<FloatingTipShell minWidth={230} tip={breakdownTip.tip}>
								<div className="mb-1 flex items-center justify-between gap-2">
									<div className="flex items-center gap-1.5 font-semibold text-[var(--console-ink)]">
										<span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: activeBreakdownSeg.color }} />
										{activeBreakdownSeg.label}
									</div>
									<span className="font-mono font-bold tabular text-[var(--console-accent)]">
										{activeBreakdownSeg.pct}%
									</span>
								</div>
								<div className="mb-1 font-mono text-sm font-extrabold tabular text-[var(--console-ink)]">
									{activeBreakdownSeg.formatted}
								</div>
								<p className="text-[10.5px] leading-relaxed text-[var(--console-muted)]">
									{activeBreakdownSeg.description}
								</p>
							</FloatingTipShell>
						)}
					</div>

					<div className="mt-3 flex items-center justify-between border-t border-[var(--console-line)] pt-2 text-[11px] text-[var(--console-muted)]">
						<span>Total tracked cost &amp; fee flags</span>
						<span className="font-mono font-bold tabular text-[var(--console-ink)]">
							{leakSegments.totalFormatted}
						</span>
					</div>
				</Card>
			</div>

			{/* Row 2: Model & Agent Pipeline Telemetry + Case Risk Matrix + Trust Proof */}
			<div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
				{/* Model & Agent Execution Telemetry */}
				<Card className="p-4">
					<div ref={agentTip.containerRef} className="relative flex h-full flex-col justify-between">
						<div>
							<div className="mb-2.5 flex items-center justify-between">
								<div className="flex items-center gap-2">
									<Cpu className="h-4 w-4 text-[var(--console-blue)]" />
									<span className="text-xs font-bold uppercase tracking-wider text-[var(--console-ink)]">
										Agent Pipeline Telemetry
									</span>
								</div>
								<Badge variant={provider?.mode === "unconfigured" ? "warn" : "ok"} className="font-mono text-[10px]">
									{provider?.mode === "unconfigured" ? "No Key" : provider?.provider || "active"}
								</Badge>
							</div>
							<div className="mb-3 truncate rounded-lg border border-[var(--console-line)] bg-[var(--console-inset)] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--console-ink)]">
								{provider?.modelDisplayName || provider?.modelName || "Configure LLM in Settings"}
							</div>
							<div className="mb-3 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--console-inset)] p-0.5 ring-1 ring-[var(--console-line)]">
								{agentStats.totalCalls === 0 ? (
									<div className="h-full w-full rounded-full bg-[var(--console-line)]" />
								) : (
									agentStats.rows.map((r) =>
										r.calls > 0 ? (
											<div
												key={r.name}
												style={{
													width: `${Math.max(4, r.pct)}%`,
													backgroundColor: r.color,
													opacity: hoveredAgent === null || hoveredAgent === r.name ? 1 : 0.4,
												}}
												onMouseMove={(e) => {
													setHoveredAgent(r.name)
													agentTip.updateTip(e.clientX, e.clientY, { name: r.name })
												}}
												onMouseLeave={() => {
													setHoveredAgent(null)
													agentTip.clearTip()
												}}
												className="h-full cursor-pointer rounded-full transition-all"
											/>
										) : null,
									)
								)}
							</div>
							<div className="space-y-1.5 text-[11.5px]">
								{agentStats.rows.map((r) => (
									<div
										key={r.name}
										onMouseMove={(e) => {
											setHoveredAgent(r.name)
											agentTip.updateTip(e.clientX, e.clientY, { name: r.name })
										}}
										onMouseLeave={() => {
											setHoveredAgent(null)
											agentTip.clearTip()
										}}
										className={cn(
											"flex items-center justify-between rounded-md px-2 py-1 transition-colors",
											hoveredAgent === r.name ? "bg-[var(--console-panel-2)]" : "hover:bg-[var(--console-panel-2)]",
										)}
									>
										<div className="flex items-center gap-2">
											<span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: r.color }} />
											<span className="font-medium text-[var(--console-ink)]">{r.name}</span>
										</div>
										<span className="font-mono text-[11px] tabular text-[var(--console-muted)]">
											{r.calls} calls · {r.avgMs}ms avg
										</span>
									</div>
								))}
							</div>
						</div>

						{activeAgentStat && agentTip.tip && (
							<FloatingTipShell minWidth={235} tip={agentTip.tip}>
								<div className="mb-1 flex items-center justify-between">
									<span className="font-mono font-bold text-[var(--console-ink)]">{activeAgentStat.name}</span>
									<span className="font-mono font-bold" style={{ color: activeAgentStat.color }}>
										{activeAgentStat.pct}% share
									</span>
								</div>
								<div className="mb-1.5 grid grid-cols-3 gap-1 rounded bg-[var(--console-inset)] p-1.5 text-center font-mono text-[10.5px]">
									<div>
										<div className="text-[9px] text-[var(--console-faint)]">CALLS</div>
										<div className="font-bold">{activeAgentStat.calls}</div>
									</div>
									<div>
										<div className="text-[9px] text-[var(--console-faint)]">AVG MS</div>
										<div className="font-bold">{activeAgentStat.avgMs}ms</div>
									</div>
									<div>
										<div className="text-[9px] text-[var(--console-faint)]">TOTAL</div>
										<div className="font-bold">{activeAgentStat.totalMs}ms</div>
									</div>
								</div>
								<p className="text-[10.5px] leading-snug text-[var(--console-muted)]">{activeAgentStat.description}</p>
							</FloatingTipShell>
						)}

						<div className="mt-3 flex items-center justify-between border-t border-[var(--console-line)] pt-2 font-mono text-[11px] text-[var(--console-muted)]">
							<span>Total tool calls: {agentStats.totalCalls}</span>
							<span>
								Q: {queueStats.waiting}w · {queueStats.active}a · {queueStats.done}d
							</span>
						</div>
					</div>
				</Card>

				{/* Case Risk & Corridor Heat-Matrix */}
				<Card className="p-4">
					<div ref={heatTip.containerRef} className="relative flex h-full flex-col justify-between">
						<div>
							<div className="mb-3 flex items-center justify-between">
								<div className="flex items-center gap-2">
									<Activity className="h-4 w-4 text-[var(--console-accent)]" />
									<span className="text-xs font-bold uppercase tracking-wider text-[var(--console-ink)]">
										Case Risk Heat-Matrix
									</span>
								</div>
								<span className="font-mono text-[11px] text-[var(--console-muted)]">{verdicts.length} cases</span>
							</div>

							{verdicts.length === 0 ? (
								<div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-[var(--console-line)] bg-[var(--console-inset)] text-xs text-[var(--console-muted)]">
									No cases audited yet.
								</div>
							) : (
								<div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
									{verdicts.slice(-30).map((v, idx) => {
										const toneClass =
											v.status === "CLEAN"
												? "border-emerald-500/35 bg-emerald-500/15 text-[var(--console-ok)]"
												: v.status === "EVIDENCE_INCOMPLETE"
													? "border-slate-500/35 bg-slate-500/15 text-[var(--console-muted)]"
													: v.status === "VARIANCE_DETECTED" || v.status === "DUPLICATE_WIRE"
														? "border-rose-500/40 bg-rose-500/15 text-[var(--console-rose)]"
														: "border-amber-500/40 bg-amber-500/15 text-[var(--console-amber)]"
										const isActive = hoveredHeatId === v.caseId
										return (
											<button
												key={v.caseId}
												type="button"
												onClick={() => onSelectCase(v.caseId)}
												onMouseMove={(e) => {
													setHoveredHeatId(v.caseId)
													heatTip.updateTip(e.clientX, e.clientY, v)
												}}
												onMouseLeave={() => {
													setHoveredHeatId(null)
													heatTip.clearTip()
												}}
												className={cn(
													"flex flex-col items-center justify-center rounded-lg border py-2 font-mono transition-all",
													toneClass,
													isActive ? "scale-105 ring-2 ring-[var(--console-accent-line)] shadow-sm" : "hover:scale-105",
												)}
											>
												<span className="text-[10px] font-bold">#{idx + 1}</span>
												<span className="text-[9px] opacity-80">{v.replay.totalLeakBps}b</span>
											</button>
										)
									})}
								</div>
							)}
						</div>

						{heatTip.tip && (
							<FloatingTipShell minWidth={230} tip={heatTip.tip}>
								<div className="mb-1 flex items-center justify-between gap-2">
									<span className="font-mono font-bold text-[var(--console-ink)]">{heatTip.tip.data.caseId}</span>
									<Badge variant={verdictBadgeVariant(heatTip.tip.data.status)} className="text-[9px]">
										{verdictStatusLabel(heatTip.tip.data.status)}
									</Badge>
								</div>
								<div className="space-y-0.5 text-[10.5px]">
									<div className="flex justify-between">
										<span className="text-[var(--console-muted)]">Corridor</span>
										<span className="font-mono font-semibold">{formatCorridorPair(heatTip.tip.data)}</span>
									</div>
									<div className="flex justify-between">
										<span className="text-[var(--console-muted)]">Settled</span>
										<span className="font-mono font-semibold tabular">
											{fmtClientMoney(heatTip.tip.data.numbers.settledMinor, heatTip.tip.data.numbers.settledCurrency)}
										</span>
									</div>
									<div className="flex justify-between">
										<span className="text-[var(--console-muted)]">Total Leak</span>
										<span className="font-mono font-semibold text-[var(--console-amber)]">
											{heatTip.tip.data.replay.totalLeakBps} bps
										</span>
									</div>
								</div>
								<div className="mt-1.5 border-t border-[var(--console-line)] pt-1 text-[10px] font-semibold text-[var(--console-accent)]">
									Click tile to inspect →
								</div>
							</FloatingTipShell>
						)}

						<div className="mt-3 flex items-center justify-between border-t border-[var(--console-line)] pt-2 text-[11px] text-[var(--console-muted)]">
							<span>Click any tile to inspect case</span>
							<div className="flex items-center gap-2 text-[10px]">
								<span className="inline-flex items-center gap-1">
									<span className="h-2 w-2 rounded-[2px] bg-emerald-500" /> Clean
								</span>
								<span className="inline-flex items-center gap-1">
									<span className="h-2 w-2 rounded-[2px] bg-amber-500" /> Flag
								</span>
								<span className="inline-flex items-center gap-1">
									<span className="h-2 w-2 rounded-[2px] bg-rose-500" /> Risk
								</span>
							</div>
						</div>
					</div>
				</Card>

				{/* Fintech Trust & Verification Scorecard */}
				<Card className="p-4">
					<div ref={trustTip.containerRef} className="relative flex h-full flex-col justify-between">
						<div>
							<div className="mb-3 flex items-center justify-between">
								<div className="flex items-center gap-2">
									<ShieldCheck className="h-4 w-4 text-[var(--console-accent)]" />
									<span className="text-xs font-bold uppercase tracking-wider text-[var(--console-ink)]">
										Trust &amp; Accuracy Proof
									</span>
								</div>
								<Lock className="h-3.5 w-3.5 text-[var(--console-accent)]" />
							</div>

							<div className="space-y-2.5 text-xs">
								{[
									{
										title: "Zero-Drift Cent Conservation",
										value: `${trustMetrics.zeroDriftPct}% (${trustMetrics.zeroDrift}/${trustMetrics.backed})`,
										pct: trustMetrics.zeroDriftPct,
										barColor: "var(--console-accent)",
										detail: "Every evidence-backed case satisfied midMarket - spread - fees - tax - settled == unexplained variance in exact integer minor units.",
									},
									{
										title: "Grounded SourceRef Citations",
										value: `${trustMetrics.citedPct}% (${trustMetrics.cited}/${trustMetrics.total})`,
										pct: trustMetrics.citedPct,
										barColor: "var(--console-ok)",
										detail: "Verdicts include structural SourceRef[] document/line pointers back to supplied invoices, MT103 fields, or CAMT.053 entries.",
									},
									{
										title: "Evidence-Backed Verdicts",
										value: `${trustMetrics.evidenceBackedPct}% (${trustMetrics.backed}/${trustMetrics.total})`,
										pct: trustMetrics.evidenceBackedPct,
										barColor: "var(--console-blue)",
										detail: "Share of audited cases backed by observed bank or platform settlement proof rather than estimates alone.",
									},
								].map((row) => (
									<div
										key={row.title}
										onMouseMove={(e) =>
											trustTip.updateTip(e.clientX, e.clientY, {
												title: row.title,
												metric: row.value,
												detail: row.detail,
											})
										}
										onMouseLeave={() => trustTip.clearTip()}
										className="cursor-default rounded-lg border border-[var(--console-line)] bg-[var(--console-inset)] px-3 py-2 transition-colors hover:border-[var(--console-line-strong)]"
									>
										<div className="mb-1.5 flex items-center justify-between gap-2">
											<span className="text-[var(--console-ink)]">{row.title}</span>
											<span className="font-mono font-bold tabular text-[var(--console-ink)]">{row.value}</span>
										</div>
										<div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--console-panel-2)]">
											<div
												className="h-full rounded-full transition-all"
												style={{ width: `${Math.max(4, row.pct)}%`, backgroundColor: row.barColor }}
											/>
										</div>
									</div>
								))}
							</div>
						</div>

						{trustTip.tip && (
							<FloatingTipShell minWidth={230} tip={trustTip.tip}>
								<div className="mb-1 flex items-center justify-between gap-2 font-semibold text-[var(--console-ink)]">
									<span>{trustTip.tip.data.title}</span>
									<span className="font-mono text-[var(--console-accent)]">{trustTip.tip.data.metric}</span>
								</div>
								<p className="text-[10.5px] leading-relaxed text-[var(--console-muted)]">{trustTip.tip.data.detail}</p>
							</FloatingTipShell>
						)}

						<div className="mt-3 border-t border-[var(--console-line)] pt-2 text-[11px] text-[var(--console-muted)]">
							Integer-cents TypeScript math · ECB rates · AES-256-GCM Vault
						</div>
					</div>
				</Card>
			</div>
		</div>
	)
}
