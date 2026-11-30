"use client"

import {
	Activity,
	AlertCircle,
	ArrowUpRight,
	BadgeCheck,
	BrainCircuit,
	Check,
	ChevronDown,
	ChevronRight,
	Clock,
	Copy,
	Download,
	FileSearch,
	Gauge,
	GitBranch,
	Info,
	Network,
	Play,
	Radar,
	RefreshCw,
	Search,
	Scale,
	Settings,
	ShieldCheck,
	Square,
	Upload,
	X,
	Zap,
} from "lucide-react"
import {
	useEffect,
	useMemo,
	useRef,
	useState,
	type ComponentType,
	type Dispatch,
	type ReactNode,
	type SetStateAction,
} from "react"
import type { CasePauseCheckpoint, PendingBreakpointDecision } from "@/core/types"
import { MarkdownContent } from "@/components/markdown-content"
import type { CaseStreamEntry, QueueStats } from "./corridor-types"
import { dataTrustLabel, verdictStatusLabel } from "./corridor-types"
import {
	AGENT_META,
	AGENT_ORDER,
	SPECIALIST_ORDER,
	type AgentCardModel,
	type AgentDisplayStatus,
	type AgentKey,
	deriveAgentCards,
	deriveMoney,
	deriveOverview,
	deriveRunStages,
	deriveTimeline,
	deriveVerdictBrief,
	formatClockTime,
	formatDuration,
	moneyLabel,
	relativeRunTime,
	type RunMoney,
	type RunOverview,
	type RunStage,
	type StageState,
	type TimelineItem,
	type Tone,
} from "./live-run-model"

type AgentFilter = "all" | AgentKey

interface LiveRunConsoleProps {
	entry: CaseStreamEntry | null
	cases: Record<string, CaseStreamEntry>
	caseOrder?: string[]
	activeCaseId: string | null
	onSelectCase: (caseId: string) => void
	sseConnected: boolean
	expandedTools: Record<string, boolean>
	onExpandedToolsChange: Dispatch<SetStateAction<Record<string, boolean>>>
	onResolveBreakpoint: (
		caseId: string,
		decision: "approve" | "reject" | "stop",
		reason?: string,
		approvalId?: string,
	) => Promise<void>
	reviewActionError: string | null
	onOpenInspector: (caseId: string) => void
	onOpenDispute: (caseId: string) => void
	onUploadRequest: () => void
	onConfigureProvider: () => void
	onRunCase: (caseId: string) => void
	runPending: boolean
	runError: string | null
	providerReady: boolean
	providerLabel: string
	queueStats: QueueStats
	showTrace?: boolean
	showCaseRail?: boolean
}

const TONE: Record<Tone, { text: string; dot: string; soft: string; border: string; panel: string }> = {
	neutral: {
		text: "text-[var(--console-muted)]",
		dot: "bg-[var(--console-faint)]",
		soft: "bg-[var(--console-panel-2)]",
		border: "border-[var(--console-line-strong)]",
		panel: "border-[var(--console-line-strong)] bg-[var(--console-panel-2)]",
	},
	info: {
		text: "text-[var(--console-blue)]",
		dot: "bg-[var(--console-blue)]",
		soft: "bg-[var(--console-blue-soft)]",
		border: "border-[var(--console-blue-line)]",
		panel: "border-[var(--console-blue-line)] bg-[var(--console-blue-soft)]",
	},
	ok: {
		text: "text-[var(--console-ok)]",
		dot: "bg-[var(--console-ok)]",
		soft: "bg-[var(--console-ok-soft)]",
		border: "border-[var(--console-ok-line)]",
		panel: "border-[var(--console-ok-line)] bg-[var(--console-ok-soft)]",
	},
	warn: {
		text: "text-[var(--console-amber)]",
		dot: "bg-[var(--console-amber)]",
		soft: "bg-[var(--console-amber-soft)]",
		border: "border-[var(--console-amber-line)]",
		panel: "border-[var(--console-amber-line)] bg-[var(--console-amber-soft)]",
	},
	bad: {
		text: "text-[var(--console-rose)]",
		dot: "bg-[var(--console-rose)]",
		soft: "bg-[var(--console-rose-soft)]",
		border: "border-[var(--console-rose-line)]",
		panel: "border-[var(--console-rose-line)] bg-[var(--console-rose-soft)]",
	},
}

const AGENT_STATUS: Record<AgentDisplayStatus, { label: string; text: string; dot: string; soft: string; border: string; bar: string }> = {
	standby: {
		label: "Standby",
		text: "text-[var(--console-faint)]",
		dot: "bg-[var(--console-faint)]",
		soft: "bg-[var(--console-panel-2)]",
		border: "border-[var(--console-line)]",
		bar: "bg-[var(--console-faint)]",
	},
	queued: {
		label: "Queued",
		text: "text-[var(--console-blue)]",
		dot: "bg-[var(--console-blue)]",
		soft: "bg-[var(--console-blue-soft)]",
		border: "border-[var(--console-blue-line)]",
		bar: "bg-[var(--console-blue)]",
	},
	running: {
		label: "Running",
		text: "text-[var(--console-accent)]",
		dot: "bg-[var(--console-accent)]",
		soft: "bg-[var(--console-accent-soft)]",
		border: "border-[var(--console-accent-line)]",
		bar: "bg-[var(--console-accent)]",
	},
	done: {
		label: "Complete",
		text: "text-[var(--console-ok)]",
		dot: "bg-[var(--console-ok)]",
		soft: "bg-[var(--console-ok-soft)]",
		border: "border-[var(--console-ok-line)]",
		bar: "bg-[var(--console-ok)]",
	},
	paused: {
		label: "Paused",
		text: "text-[var(--console-amber)]",
		dot: "bg-[var(--console-amber)]",
		soft: "bg-[var(--console-amber-soft)]",
		border: "border-[var(--console-amber-line)]",
		bar: "bg-[var(--console-amber)]",
	},
	failed: {
		label: "Failed",
		text: "text-[var(--console-rose)]",
		dot: "bg-[var(--console-rose)]",
		soft: "bg-[var(--console-rose-soft)]",
		border: "border-[var(--console-rose-line)]",
		bar: "bg-[var(--console-rose)]",
	},
}

const AGENT_ICON: Record<AgentKey, ComponentType<{ className?: string }>> = {
	auditor: BrainCircuit,
	terms: Scale,
	fx: Gauge,
	wire: Network,
	anomaly: Radar,
}

const AGENT_CHIP: Record<AgentKey, string> = {
	auditor: "border-[var(--console-accent-line)] bg-[var(--console-accent-soft)] text-[var(--console-accent)]",
	terms: "border-[var(--console-blue-line)] bg-[var(--console-blue-soft)] text-[var(--console-blue)]",
	fx: "border-[var(--console-violet-line)] bg-[var(--console-violet-soft)] text-[var(--console-violet)]",
	wire: "border-[var(--console-ok-line)] bg-[var(--console-ok-soft)] text-[var(--console-ok)]",
	anomaly: "border-[var(--console-amber-line)] bg-[var(--console-amber-soft)] text-[var(--console-amber)]",
}

const STAGE_STYLE: Record<StageState, string> = {
	done: "border-[var(--console-ok-line)] bg-[var(--console-ok-soft)] text-[var(--console-ok)]",
	active: "border-[var(--console-accent-line)] bg-[var(--console-accent-soft)] text-[var(--console-accent)]",
	pending: "border-[var(--console-line)] bg-[var(--console-inset)] text-[var(--console-faint)]",
	blocked: "border-[var(--console-rose-line)] bg-[var(--console-rose-soft)] text-[var(--console-rose)]",
}

function verdictTone(status: string): Tone {
	if (status === "CLEAN" || status === "ORPHAN_MATCHED") return "ok"
	if (status === "VARIANCE_WITHIN_THRESHOLD" || status === "EVIDENCE_INCOMPLETE") return "warn"
	return "bad"
}

function caseStatus(entry: CaseStreamEntry | undefined): { label: string; tone: Tone } {
	if (!entry) return { label: "Unknown", tone: "neutral" }
	if (entry.pending) return { label: "Human gate", tone: "warn" }
	if (entry.verdict) return { label: verdictStatusLabel(entry.verdict.status), tone: verdictTone(entry.verdict.status) }
	if (entry.events.some((event) => event.kind === "agent.failed" || event.kind === "error")) return { label: "Failed", tone: "bad" }
	if (Object.values(entry.agents).some((agent) => agent.status === "running")) return { label: "Live", tone: "info" }
	if (entry.events.length > 0) return { label: "Queued", tone: "neutral" }
	return { label: "Queued", tone: "neutral" }
}

function prettyJson(value?: string): string {
	if (!value) return "No payload captured."
	try {
		return JSON.stringify(JSON.parse(value), null, 2)
	} catch {
		return value
	}
}

function StatusPill({ status }: { status: AgentDisplayStatus }) {
	const style = AGENT_STATUS[status]
	return (
		<span
			className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] ${style.soft} ${style.border} ${style.text}`}
		>
			{status === "running" ? <span className="console-live-dot" /> : <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />}
			{style.label}
		</span>
	)
}

function AgentChip({ agent }: { agent: AgentKey }) {
	const Icon = AGENT_ICON[agent]
	return (
		<span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-[0.08em] ${AGENT_CHIP[agent]}`}>
			<Icon className="h-2.5 w-2.5" />
			{AGENT_META[agent].short}
		</span>
	)
}

function ToneTag({ tone, children }: { tone: Tone; children: ReactNode }) {
	const style = TONE[tone]
	return (
		<span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.08em] ${style.soft} ${style.border} ${style.text}`}>
			{children}
		</span>
	)
}

function ConsoleButton({
	children,
	onClick,
	variant = "outline",
	disabled,
	title,
	className,
}: {
	children: ReactNode
	onClick?: () => void
	variant?: "primary" | "outline" | "ghost" | "danger"
	disabled?: boolean
	title?: string
	className?: string
}) {
	const variants: Record<string, string> = {
		primary:
			"border-[var(--console-accent-line)] bg-[var(--console-accent-soft)] text-[var(--console-accent)] hover:border-[var(--console-accent)] hover:bg-[var(--console-accent-soft)]",
		outline:
			"border-[var(--console-line-strong)] bg-[var(--console-panel-2)] text-[var(--console-ink)] hover:border-[var(--console-accent-line)] hover:text-[var(--console-accent)]",
		ghost: "border-transparent bg-transparent text-[var(--console-muted)] hover:bg-[var(--console-panel-2)] hover:text-[var(--console-ink)]",
		danger:
			"border-[var(--console-rose-line)] bg-[var(--console-rose-soft)] text-[var(--console-rose)] hover:border-[var(--console-rose)]",
	}
	return (
		<button
			type="button"
			onClick={onClick}
			disabled={disabled}
			title={title}
			className={`inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[10.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${variants[variant]} ${className ?? ""}`}
		>
			{children}
		</button>
	)
}

function CaseRail({
	cases,
	caseOrder,
	activeCaseId,
	onSelectCase,
	onUploadRequest,
	queueStats,
}: {
	cases: Record<string, CaseStreamEntry>
	caseOrder?: string[]
	activeCaseId: string | null
	onSelectCase: (caseId: string) => void
	onUploadRequest: () => void
	queueStats: QueueStats
}) {
	const ids = caseOrder?.length ? caseOrder.filter((id) => cases[id]) : Object.keys(cases)
	return (
		<div className="sticky top-0 z-20 flex items-center gap-2 border-b border-[var(--console-line)] bg-[var(--console-panel)] px-2.5 py-2 md:px-3.5">
			<div className="hidden shrink-0 items-center gap-2 sm:flex">
				<Activity className="h-3.5 w-3.5 text-[var(--console-accent)]" />
				<span className="console-label">Case queue</span>
			</div>
			<div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
				{ids.length === 0 ? (
					<span className="px-1 text-[10.5px] text-[var(--console-faint)]">No cases ingested yet.</span>
				) : (
					ids.map((caseId) => {
						const item = cases[caseId]
						const status = caseStatus(item)
						const active = caseId === activeCaseId
						return (
							<button
								key={caseId}
								type="button"
								onClick={() => onSelectCase(caseId)}
								title={`${caseId} · ${item?.title ?? "Untitled case"}`}
								className={`group flex min-w-[158px] max-w-[228px] shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
									active
										? "border-[var(--console-accent-line)] bg-[var(--console-accent-soft)]"
										: "border-transparent hover:border-[var(--console-line)] hover:bg-[var(--console-panel-2)]"
								}`}
							>
								<span className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONE[status.tone].dot}`} />
								<span className="min-w-0 flex-1">
									<span className="flex items-center gap-1.5">
										<span className="truncate font-mono text-[10px] font-bold text-[var(--console-ink)]">{caseId}</span>
										<span className={`truncate text-[8.5px] font-bold uppercase tracking-[0.08em] ${TONE[status.tone].text}`}>
											{status.label}
										</span>
									</span>
									<span className="mt-0.5 block truncate text-[10px] text-[var(--console-faint)]">
										{item?.title ?? "Waiting for case details"}
									</span>
								</span>
							</button>
						)
					})
				)}
			</div>
			<div className="hidden shrink-0 items-center gap-2 lg:flex">
				<span className="font-mono text-[9.5px] text-[var(--console-faint)]">
					{queueStats.active} active · {queueStats.waiting} wait
				</span>
			</div>
			<ConsoleButton variant="outline" onClick={onUploadRequest} title="Ingest a new settlement source">
				<Upload className="h-3 w-3" />
				<span className="hidden sm:inline">Ingest source</span>
			</ConsoleButton>
		</div>
	)
}

function Kpi({
	label,
	value,
	hint,
	tone = "neutral",
	icon: Icon,
}: {
	label: string
	value: string
	hint: string
	tone?: Tone
	icon: ComponentType<{ className?: string }>
}) {
	return (
		<div className="console-inset rounded-lg px-2.5 py-2">
			<div className="flex items-center justify-between gap-2">
				<span className="console-label">{label}</span>
				<Icon className={`h-3 w-3 ${TONE[tone].text}`} />
			</div>
			<div className={`mt-1 truncate font-mono text-[14px] font-semibold tracking-tight ${TONE[tone].text}`}>{value}</div>
			<div className="mt-0.5 truncate text-[9.5px] text-[var(--console-faint)]">{hint}</div>
		</div>
	)
}

function HealthItem({ label, value, tone = "neutral", title }: { label: string; value: string; tone?: Tone; title?: string }) {
	return (
		<div className="flex min-w-0 items-center gap-2 rounded-md border border-[var(--console-line)] bg-[var(--console-inset)] px-2 py-1.5">
			<span className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONE[tone].dot}`} />
			<div className="min-w-0">
				<div className="console-label">{label}</div>
				<div className="truncate text-[10px] font-semibold text-[var(--console-ink)]" title={title ?? value}>
					{value}
				</div>
			</div>
		</div>
	)
}

function CommandDeck({
	entry,
	overview,
	cards,
	money,
	sseConnected,
	providerReady,
	providerLabel,
	queueStats,
	runPending,
	runError,
	onRunCase,
	onOpenInspector,
	onOpenDispute,
	onConfigureProvider,
}: {
	entry: CaseStreamEntry
	overview: RunOverview
	cards: AgentCardModel[]
	money: RunMoney
	sseConnected: boolean
	providerReady: boolean
	providerLabel: string
	queueStats: QueueStats
	runPending: boolean
	runError: string | null
	onRunCase: (caseId: string) => void
	onOpenInspector: (caseId: string) => void
	onOpenDispute: (caseId: string) => void
	onConfigureProvider: () => void
}) {
	const running = cards.some((card) => card.status === "running")
	const live = running || Boolean(entry.pending)
	const pausedAtCheckpoint = Boolean(entry.pauseCheckpoint)
	const canRun = !entry.verdict && !live && !runPending
	const runLabel = runPending
		? "Launching…"
		: entry.verdict
			? "Audit complete"
			: pausedAtCheckpoint
				? "Resume checkpoint"
				: live
					? "Run in progress"
					: entry.events.length > 0
						? "Re-run audit"
						: "Launch audit"
	const exposure =
		money.recoverableMinor !== undefined && money.recoverableMinor > 0
			? {
					label: "Recoverable",
					value: moneyLabel(money.recoverableMinor, money.currency),
					hint: "Fee clause exposure",
					tone: "bad" as Tone,
				}
			: money.varianceMinor !== undefined && money.varianceMinor !== 0
				? {
						label: "Variance",
						value: moneyLabel(money.varianceMinor, money.currency),
						hint: "Unexplained cent proof delta",
						tone: "warn" as Tone,
					}
				: {
						label: "Open exposure",
						value: money.hasAny ? moneyLabel(0, money.currency) : "—",
						hint: money.hasAny ? "No material leak detected" : "Awaiting specialist math",
						tone: money.hasAny ? ("ok" as Tone) : ("neutral" as Tone),
					}
	const fxValue =
		money.fxSpreadBps !== undefined
			? `${money.fxSpreadBps.toFixed(1)} bps`
			: money.fxSpreadMinor !== undefined
				? moneyLabel(money.fxSpreadMinor, money.currency)
				: "—"

	return (
		<section className="console-panel relative overflow-hidden rounded-xl">
			<div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--console-accent-line)] to-transparent" />
			<div className="p-3 md:p-3.5">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div className="min-w-0 flex-1">
						<div className="flex flex-wrap items-center gap-2">
							<span className="console-label">Live operations console</span>
							<ToneTag tone={overview.statusTone}>
								{overview.statusTone === "info" ? <span className="console-live-dot mr-1" /> : null}
								{overview.statusLabel}
							</ToneTag>
							<span className="font-mono text-[9.5px] text-[var(--console-faint)]">{entry.caseId}</span>
						</div>
						<h1 className="mt-1.5 truncate text-[17px] font-semibold tracking-tight text-[var(--console-ink)]" title={entry.title}>
							{entry.title}
						</h1>
						<div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[var(--console-muted)]">
							<span className="rounded border border-[var(--console-line-strong)] bg-[var(--console-panel-2)] px-1.5 py-0.5 font-mono font-semibold text-[var(--console-ink)]">
								{entry.corridor || "Corridor pending"}
							</span>
							{entry.channelLabel ? <span>{entry.channelLabel}</span> : null}
							<span className="text-[var(--console-faint)]">·</span>
							<span>{overview.phaseLabel}</span>
							<span className="text-[var(--console-faint)]">·</span>
							<span className="font-mono">{overview.elapsed} elapsed</span>
							<span className="text-[var(--console-faint)]">·</span>
							<span>Started {formatClockTime(new Date(entry.startedAt).toISOString())}</span>
						</div>
					</div>

					<div className="flex flex-wrap items-center gap-1.5">
						<ConsoleButton
							variant="primary"
							onClick={() => onRunCase(entry.caseId)}
							disabled={!canRun || !providerReady}
							title={
								!providerReady
									? "Configure an LLM provider before launching an audit"
									: entry.verdict
										? "This case already has a final verdict"
										: live
											? "This audit is already running"
											: "Queue this case for an immediate audit"
							}
						>
							{runPending ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
							{runLabel}
						</ConsoleButton>
						<ConsoleButton variant="outline" onClick={() => onOpenInspector(entry.caseId)} title="Open the full case file">
							<FileSearch className="h-3 w-3" />
							Case file
						</ConsoleButton>
						{entry.verdict?.disputeNotice ? (
							<ConsoleButton variant="outline" onClick={() => onOpenDispute(entry.caseId)} title="Open the generated review request">
								<Download className="h-3 w-3" />
								Dispute pack
							</ConsoleButton>
						) : null}
					</div>
				</div>

				<div className="mt-3 grid grid-cols-2 gap-1.5 lg:grid-cols-4">
					<Kpi
						label="Invoiced"
						value={moneyLabel(money.invoicedMinor, money.invoicedCurrency)}
						hint="Contract obligation"
						icon={BadgeCheck}
					/>
					<Kpi
						label="Settled"
						value={moneyLabel(money.settledMinor, money.settledCurrency)}
						hint={entry.channelLabel ?? "Bank credit"}
						icon={ArrowUpRight}
					/>
					<Kpi
						label="FX spread"
						value={fxValue}
						hint={money.fxSpreadBps !== undefined ? "vs ECB mid-market" : "Awaiting FX benchmark"}
						tone={money.fxSpreadBps !== undefined && money.fxSpreadBps > 150 ? "warn" : "neutral"}
						icon={Gauge}
					/>
					<Kpi label={exposure.label} value={exposure.value} hint={exposure.hint} tone={exposure.tone} icon={ShieldCheck} />
				</div>

				<div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
					<HealthItem
						label="Provider"
						value={providerReady ? "Connected" : "Not configured"}
						tone={providerReady ? "ok" : "warn"}
						title={providerLabel}
					/>
					<HealthItem
						label="Telemetry"
						value={sseConnected ? "SSE live" : "Reconnecting"}
						tone={sseConnected ? "ok" : "warn"}
					/>
					<HealthItem
						label="Queue"
						value={`${queueStats.waiting} wait · ${queueStats.active} active`}
						tone={queueStats.failed > 0 ? "warn" : "neutral"}
						title={`${queueStats.done} done · ${queueStats.failed} failed`}
					/>
					<HealthItem label="Trace" value={`${overview.eventCount} events`} tone="neutral" />
				</div>

				{!providerReady ? (
					<div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--console-amber-line)] bg-[var(--console-amber-soft)] px-2.5 py-2 text-[10.5px] text-[var(--console-amber)]">
						<AlertCircle className="h-3.5 w-3.5 shrink-0" />
						<span className="min-w-0 flex-1">
							No LLM provider is configured. New cases are stored but stay queued until a key is added.
						</span>
						<ConsoleButton variant="outline" onClick={onConfigureProvider}>
							Configure provider
						</ConsoleButton>
					</div>
				) : null}

				{runError ? (
					<div
						role="alert"
						className="mt-2 flex items-center gap-2 rounded-lg border border-[var(--console-rose-line)] bg-[var(--console-rose-soft)] px-2.5 py-2 text-[10.5px] text-[var(--console-rose)]"
					>
						<AlertCircle className="h-3.5 w-3.5 shrink-0" />
						<span className="min-w-0 flex-1">{runError}</span>
					</div>
				) : null}
			</div>
		</section>
	)
}

function PhaseRail({ stages }: { stages: RunStage[] }) {
	const done = stages.filter((stage) => stage.state === "done").length
	return (
		<section className="console-panel rounded-xl px-3 py-2.5">
			<div className="mb-2 flex items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<GitBranch className="h-3.5 w-3.5 text-[var(--console-accent)]" />
					<span className="console-label">Audit pipeline</span>
				</div>
				<span className="font-mono text-[9.5px] text-[var(--console-faint)]">
					{done}/{stages.length} stages
				</span>
			</div>
			<div className="overflow-x-auto pb-0.5">
				<ol className="flex min-w-[560px] items-start">
					{stages.map((stage, index) => (
						<li key={stage.id} className="relative flex-1">
							{index < stages.length - 1 ? (
								<span
									className={`absolute left-1/2 top-[11px] h-px w-full ${
										stage.state === "done" ? "bg-[var(--console-ok-line)]" : "bg-[var(--console-line)]"
									}`}
								/>
							) : null}
							<div className="relative flex flex-col items-center px-1 text-center">
								<span
									className={`relative z-10 flex h-[22px] w-[22px] items-center justify-center rounded-full border text-[9.5px] font-bold ${STAGE_STYLE[stage.state]}`}
								>
									{stage.state === "done" ? (
										<Check className="h-3 w-3" />
									) : stage.state === "blocked" ? (
										<X className="h-3 w-3" />
									) : (
										index + 1
									)}
								</span>
								<span
									className={`mt-1.5 text-[9px] font-bold uppercase tracking-[0.08em] ${
										stage.state === "active"
											? "text-[var(--console-accent)]"
											: stage.state === "done"
												? "text-[var(--console-ink)]"
												: stage.state === "blocked"
													? "text-[var(--console-rose)]"
													: "text-[var(--console-faint)]"
									}`}
								>
									{stage.short}
								</span>
								<span className="mt-0.5 line-clamp-1 max-w-[110px] text-[9px] text-[var(--console-faint)]">{stage.detail}</span>
							</div>
						</li>
					))}
				</ol>
			</div>
		</section>
	)
}

function ProgressBar({ card }: { card: AgentCardModel }) {
	const style = AGENT_STATUS[card.status]
	return (
		<div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--console-inset)]">
			<div
				className={`h-full rounded-full transition-all duration-700 ${style.bar} ${card.status === "running" ? "console-sweep" : ""}`}
				style={{ width: `${card.progress}%` }}
			/>
		</div>
	)
}

function LeadAgentCard({ card, selected, onSelect }: { card: AgentCardModel; selected: boolean; onSelect: () => void }) {
	const Icon = AGENT_ICON.auditor
	const style = AGENT_STATUS[card.status]
	return (
		<button
			type="button"
			onClick={onSelect}
			aria-pressed={selected}
			className={`console-panel group relative w-full overflow-hidden rounded-xl p-3 text-left transition-colors ${
				selected ? "border-[var(--console-accent-line)] ring-1 ring-[var(--console-accent-line)]" : "hover:border-[var(--console-line-strong)]"
			}`}
		>
			<div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--console-accent-line)] to-transparent" />
			<div className="flex items-start gap-2.5">
				<span
					className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${style.border} ${style.soft} ${style.text}`}
				>
					<Icon className="h-4 w-4" />
				</span>
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-1.5">
						<span className="console-label">Lead auditor</span>
						<span className="font-mono text-[9px] text-[var(--console-faint)]">AuditorAgent</span>
						<StatusPill status={card.status} />
						{card.failureSource ? <ToneTag tone="bad">{card.failureSource}</ToneTag> : null}
						<span className="ml-auto font-mono text-[10px] text-[var(--console-muted)]">{card.elapsed ?? "—"}</span>
					</div>
					<MarkdownContent
						markdown={card.activity || "Standing by for the next settlement case."}
						variant="compact"
						className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-[var(--console-ink)]"
					/>
					{card.narration ? (
						<MarkdownContent
							markdown={card.narration}
							variant="compact"
							className="mt-1 line-clamp-1 font-mono text-[9.5px] leading-snug text-[var(--console-faint)]"
						/>
					) : null}
					<div className="mt-2 flex items-center gap-2">
						<ProgressBar card={card} />
						<span className="shrink-0 font-mono text-[9px] text-[var(--console-faint)]">
							{card.doneToolCount}/{card.toolCount} tools
						</span>
					</div>
				</div>
			</div>
		</button>
	)
}

function SpecialistCard({ card, selected, onSelect }: { card: AgentCardModel; selected: boolean; onSelect: () => void }) {
	const Icon = AGENT_ICON[card.key]
	const style = AGENT_STATUS[card.status]
	const inactive = card.status === "standby"
	return (
		<button
			type="button"
			onClick={onSelect}
			aria-pressed={selected}
			className={`console-panel-quiet group relative flex h-full flex-col rounded-xl p-2.5 text-left transition-colors ${
				selected
					? "border-[var(--console-accent-line)] ring-1 ring-[var(--console-accent-line)]"
					: "hover:border-[var(--console-line-strong)]"
			} ${inactive ? "opacity-75" : ""}`}
		>
			<div className="flex items-center gap-1.5">
				<span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${style.border} ${style.soft} ${style.text}`}>
					<Icon className="h-3.5 w-3.5" />
				</span>
				<div className="min-w-0 flex-1">
					<div className="flex items-center gap-1">
						<span className="truncate text-[10.5px] font-bold text-[var(--console-ink)]">{card.label}</span>
						{card.isExpected ? null : <span className="text-[8px] uppercase tracking-wider text-[var(--console-faint)]">optional</span>}
					</div>
					<div className="truncate font-mono text-[8.5px] text-[var(--console-faint)]">{card.name}</div>
				</div>
				<StatusPill status={card.status} />
			</div>
			<MarkdownContent
				markdown={card.activity}
				variant="compact"
				className="mt-1.5 line-clamp-3 min-h-[2.9em] text-[10px] leading-snug text-[var(--console-muted)]"
			/>
			<div className="mt-auto pt-2">
				<div className="flex items-center gap-1.5">
					<ProgressBar card={card} />
					<span className="shrink-0 font-mono text-[8.5px] text-[var(--console-faint)]">
						{card.doneToolCount}/{card.toolCount}
					</span>
				</div>
				<div className="mt-1 flex items-center justify-between gap-1 font-mono text-[8.5px] text-[var(--console-faint)]">
					<span className="truncate">{card.role}</span>
					<span className="shrink-0">{card.elapsed ?? "—"}</span>
				</div>
			</div>
		</button>
	)
}

function AgentFleet({
	cards,
	selected,
	onSelect,
}: {
	cards: AgentCardModel[]
	selected: AgentFilter
	onSelect: (agent: AgentKey) => void
}) {
	const lead = cards.find((card) => card.isLead)
	const specialists = SPECIALIST_ORDER.map((key) => cards.find((card) => card.key === key)).filter(
		(card): card is AgentCardModel => Boolean(card),
	)
	const active = cards.filter((card) => card.status === "running").length
	return (
		<section className="space-y-2">
			<div className="flex items-end justify-between gap-2 px-0.5">
				<div>
					<div className="flex items-center gap-2">
						<BrainCircuit className="h-3.5 w-3.5 text-[var(--console-accent)]" />
						<span className="console-label">Agent fleet</span>
					</div>
					<p className="mt-0.5 text-[9.5px] text-[var(--console-faint)]">
						Lead auditor plus four financial specialists, hired on demand per corridor.
					</p>
				</div>
				<span className="shrink-0 font-mono text-[9.5px] text-[var(--console-faint)]">{active} active</span>
			</div>
			{lead ? <LeadAgentCard card={lead} selected={selected === "auditor"} onSelect={() => onSelect("auditor")} /> : null}
			<div className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-4">
				{specialists.map((card) => (
					<SpecialistCard
						key={card.key}
						card={card}
						selected={selected === card.key}
						onSelect={() => onSelect(card.key)}
					/>
				))}
			</div>
		</section>
	)
}

function HumanGate({
	pending,
	reviewActionError,
	onResolve,
}: {
	pending: PendingBreakpointDecision
	reviewActionError: string | null
	onResolve: (decision: "approve" | "reject" | "stop", reason?: string) => Promise<void>
}) {
	const [steerOpen, setSteerOpen] = useState(false)
	const [steerReason, setSteerReason] = useState("")
	const [busy, setBusy] = useState<"approve" | "reject" | "stop" | null>(null)

	const resolve = async (decision: "approve" | "reject" | "stop") => {
		if (busy) return
		setBusy(decision)
		try {
			await onResolve(
				decision,
				decision === "reject" ? steerReason.trim() || "Treat as approved SHA fee." : undefined,
			)
			if (decision !== "stop") {
				setSteerOpen(false)
				setSteerReason("")
			}
		} catch {
			// The parent surfaces the server error through reviewActionError.
		} finally {
			setBusy(null)
		}
	}

	return (
		<section className="relative overflow-hidden rounded-xl border border-[var(--console-amber-line)] bg-[var(--console-amber-soft)] p-3 md:p-3.5">
			<div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--console-amber)] to-transparent" />
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="flex items-center gap-2">
					<span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--console-amber-line)] bg-[var(--console-amber-soft)] text-[var(--console-amber)]">
						<Square className="h-3.5 w-3.5" />
					</span>
					<div>
						<div className="console-label text-[var(--console-amber)]">Human authorization gate</div>
						<div className="text-[10px] text-[var(--console-muted)]">
							{pending.agentName} · {pending.toolName.replace(/_/g, " ")}
						</div>
					</div>
				</div>
				<div className="flex flex-wrap items-center gap-1.5">
					<ToneTag tone="warn">{pending.riskLabel || "Operator review"}</ToneTag>
					<span className="font-mono text-[10px] font-semibold text-[var(--console-amber)]">
						{moneyLabel(pending.recoverableMinor, pending.currency)}
					</span>
				</div>
			</div>

			<p className="mt-2 text-[12px] font-semibold leading-snug text-[var(--console-ink)]">{pending.question}</p>
			<div className="mt-2 rounded-lg border border-[var(--console-amber-line)] bg-[var(--console-inset)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--console-muted)]">
				{pending.proofLine}
			</div>

			{reviewActionError ? (
				<p role="alert" className="mt-2 rounded-md border border-[var(--console-rose-line)] bg-[var(--console-rose-soft)] px-2.5 py-1.5 text-[10.5px] text-[var(--console-rose)]">
					{reviewActionError}
				</p>
			) : null}

			<div className="mt-2.5 flex flex-wrap items-center gap-1.5">
				<button
					type="button"
					onClick={() => void resolve("approve")}
					disabled={Boolean(busy)}
					className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[var(--console-amber)] bg-[var(--console-amber)] px-2.5 text-[10.5px] font-bold text-[#1a1205] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
				>
					{busy === "approve" ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
					Approve &amp; finalize
				</button>
				<ConsoleButton variant="outline" onClick={() => setSteerOpen((value) => !value)}>
					<X className="h-3 w-3" />
					Reject &amp; steer
				</ConsoleButton>
				<ConsoleButton variant="danger" onClick={() => void resolve("stop")} disabled={Boolean(busy)}>
					{busy === "stop" ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Square className="h-3 w-3" />}
					Stop case
				</ConsoleButton>
			</div>

			{steerOpen ? (
				<div className="mt-2 flex flex-wrap gap-1.5">
					<input
						type="text"
						autoFocus
						value={steerReason}
						onChange={(event) => setSteerReason(event.target.value)}
						placeholder="Instruction for the lead auditor, e.g. client agreed to split the fee"
						className="h-8 min-w-[220px] flex-1 rounded-lg border border-[var(--console-line-strong)] bg-[var(--console-inset)] px-2.5 text-[10.5px] text-[var(--console-ink)] placeholder:text-[var(--console-faint)] focus:border-[var(--console-amber)] focus:outline-none"
					/>
					<ConsoleButton variant="primary" onClick={() => void resolve("reject")} disabled={Boolean(busy)}>
						{busy === "reject" ? <RefreshCw className="h-3 w-3 animate-spin" /> : <ChevronRight className="h-3 w-3" />}
						Send override
					</ConsoleButton>
				</div>
			) : null}

			<details className="mt-2 text-[10px] text-[var(--console-muted)]">
				<summary className="cursor-pointer select-none font-semibold text-[var(--console-faint)] hover:text-[var(--console-muted)]">
					Review gate payload
				</summary>
				<pre className="mt-1.5 max-h-44 overflow-auto rounded-lg border border-[var(--console-line)] bg-[var(--console-inset)] p-2 font-mono text-[9.5px] leading-relaxed">
					{prettyJson(pending.argsJson)}
				</pre>
			</details>
		</section>
	)
}

function PauseCheckpointPanel({
	checkpoint,
	caseId,
	now,
	runPending,
	providerReady,
	onResume,
	onConfigureProvider,
}: {
	checkpoint: CasePauseCheckpoint
	caseId: string
	now: number
	runPending: boolean
	providerReady: boolean
	onResume: (caseId: string) => void
	onConfigureProvider: () => void
}) {
	const isRateLimit = checkpoint.reason === "rate_limit"
	const nextProbeMs = Date.parse(checkpoint.nextProbeAt)
	const secondsUntilProbe = Number.isFinite(nextProbeMs) ? Math.max(0, Math.ceil((nextProbeMs - now) / 1000)) : null
	const completedCount = checkpoint.completedRoles.length
	const delegatedCount = checkpoint.delegatedRoles.length

	return (
		<section className="relative overflow-hidden rounded-xl border border-[var(--console-amber-line)] bg-[var(--console-amber-soft)] p-3 md:p-3.5">
			<div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--console-amber)] to-transparent" />
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-2">
						<span className="console-label text-[var(--console-amber)]">
							{isRateLimit ? "Rate limit paused · Auto-resume active" : "Provider configuration paused · Checkpoint saved"}
						</span>
						<ToneTag tone="warn">{checkpoint.checkpointId}</ToneTag>
					</div>
					<p className="mt-1.5 text-[12px] font-semibold leading-snug text-[var(--console-ink)]">
						{isRateLimit
							? "Model hit a rate limit or temporary cooldown — completed work is safely checkpointed and will resume automatically once the model responds."
							: "Provider credentials or model need attention — completed work is safely checkpointed until you update Settings or click Resume."}
					</p>
					<div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-[var(--console-muted)]">
						<span>
							Saved progress: {delegatedCount > 0 ? `${completedCount}/${delegatedCount} specialists` : "Planning stage"}
						</span>
						{isRateLimit && secondsUntilProbe !== null ? (
							<span>
								{secondsUntilProbe > 0 ? `Next background health pulse in ${secondsUntilProbe}s` : "Checking model readiness…"}
							</span>
						) : null}
					</div>
					{checkpoint.message ? (
						<p className="mt-1.5 line-clamp-2 rounded-md border border-[var(--console-amber-line)] bg-[var(--console-inset)] px-2.5 py-1.5 font-mono text-[9.5px] text-[var(--console-muted)]">
							{checkpoint.message}
						</p>
					) : null}
				</div>
				<div className="flex shrink-0 flex-wrap items-center gap-1.5">
					<ConsoleButton
						variant="primary"
						onClick={() => onResume(caseId)}
						disabled={runPending || !providerReady}
						title="Immediately resume this audit from its saved checkpoint"
					>
						{runPending ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
						Resume now
					</ConsoleButton>
					<ConsoleButton variant="outline" onClick={onConfigureProvider} title="Switch provider, API key, or model">
						<Settings className="h-3 w-3" />
						Switch provider / model
					</ConsoleButton>
				</div>
			</div>
		</section>
	)
}

function VerdictPanel({
	entry,
	onOpenInspector,
	onOpenDispute,
}: {
	entry: CaseStreamEntry
	onOpenInspector: (caseId: string) => void
	onOpenDispute: (caseId: string) => void
}) {
	const verdict = entry.verdict
	if (!verdict) return null
	const tone = verdictTone(verdict.status)
	const numbers = verdict.numbers
	const brief = deriveVerdictBrief(verdict)
	return (
		<section className={`relative overflow-hidden rounded-xl border p-4 md:p-5 ${TONE[tone].panel}`}>
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="flex items-center gap-2">
					<span className={`flex h-7 w-7 items-center justify-center rounded-lg border ${TONE[tone].border} ${TONE[tone].soft} ${TONE[tone].text}`}>
						<ShieldCheck className="h-3.5 w-3.5" />
					</span>
					<div>
						<div className={`console-label ${TONE[tone].text}`}>Final verdict</div>
						<div className="text-[12px] font-semibold text-[var(--console-ink)]">{verdictStatusLabel(verdict.status)}</div>
					</div>
				</div>
				<div className="flex flex-wrap items-center gap-1.5">
					<span className="font-mono text-[9.5px] text-[var(--console-faint)]">
						{verdict.completedAt ? formatClockTime(verdict.completedAt) : "—"}
					</span>
					<ConsoleButton variant="outline" onClick={() => onOpenInspector(verdict.caseId)}>
						<FileSearch className="h-3 w-3" />
						Full fields
					</ConsoleButton>
					{verdict.disputeNotice ? (
						<ConsoleButton variant="primary" onClick={() => onOpenDispute(verdict.caseId)}>
							<Download className="h-3 w-3" />
							Review request
						</ConsoleButton>
					) : null}
				</div>
			</div>
			<div className="mt-4 border-t border-[var(--console-line)] pt-3.5">
				<div className="mb-2 flex flex-wrap items-center justify-between gap-2">
					<div className="console-label">Audit summary</div>
					{verdict.dataTrust ? (
						<ToneTag tone={verdict.dataTrust.level === "VERIFIED_OBSERVED" ? "ok" : verdict.dataTrust.level === "PARTIAL_WITH_ASSUMPTIONS" ? "warn" : "bad"}>
							{dataTrustLabel(verdict.dataTrust.level)}
						</ToneTag>
					) : null}
				</div>
				<div className="console-inset rounded-lg border border-[var(--console-line)] p-3">
					<div className="console-label text-[#75e4c7]">Finding</div>
					<MarkdownContent markdown={brief.headline} className="mt-1 text-[12px] leading-[1.6] text-[var(--console-ink)] md:text-[12.5px]" />
				</div>
				<div className="mt-2.5 grid grid-cols-1 gap-x-4 gap-y-1.5 rounded-lg border border-[var(--console-line)] bg-[var(--console-inset)] p-3 text-[11px] sm:grid-cols-2">
					{brief.rows.map((row) => (
						<div key={row.label} className="flex items-baseline justify-between gap-2 border-b border-[var(--console-line)]/50 pb-1 last:border-b-0 sm:[&:nth-last-child(-n+2)]:border-b-0">
							<span className="shrink-0 font-medium text-[var(--console-muted)]">{row.label}</span>
							<span className={`text-right font-mono text-[10.5px] font-semibold ${row.tone ? TONE[row.tone].text : "text-[var(--console-ink)]"}`}>
								{row.value}
							</span>
						</div>
					))}
				</div>
				<div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-0.5 text-[10px] text-[var(--console-muted)]">
					<span>
						<span className="font-semibold">Checks:</span> <span className="font-mono">{brief.checksSummary}</span>
					</span>
					<span>{brief.citationsSummary}</span>
				</div>
			</div>
			{verdict.dataTrust && (verdict.dataTrust.missingFields.length > 0 || verdict.dataTrust.assumptions.length > 0 || verdict.dataTrust.warnings.length > 0) ? (
				<div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-[var(--console-ink)]">
					<div className="console-label text-amber-300">Data trust &amp; source gaps</div>
					{verdict.dataTrust.missingFields.length > 0 ? (
						<div className="mt-1">
							<span className="font-semibold text-[var(--console-muted)]">Missing fields: </span>
							<span className="font-mono text-[10.5px]">{verdict.dataTrust.missingFields.join(", ")}</span>
						</div>
					) : null}
					{verdict.dataTrust.assumptions.length > 0 ? (
						<div className="mt-1 text-[var(--console-muted)]">
							<span className="font-semibold">Assumptions: </span>
							{verdict.dataTrust.assumptions.join(" · ")}
						</div>
					) : null}
					{verdict.dataTrust.warnings.length > 0 ? (
						<div className="mt-1 text-amber-200">
							<span className="font-semibold">Warnings: </span>
							{verdict.dataTrust.warnings.join(" · ")}
						</div>
					) : null}
				</div>
			) : null}
			<div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
				{[
					{ label: "Invoiced", value: moneyLabel(numbers.invoicedMinor, numbers.invoicedCurrency) },
					{ label: "Settled", value: moneyLabel(numbers.settledMinor, numbers.settledCurrency) },
					{
						label: "Recoverable",
						value: moneyLabel(numbers.recoverableFeeMinor, numbers.settledCurrency),
						tone: numbers.recoverableFeeMinor > 0 ? ("bad" as Tone) : ("ok" as Tone),
					},
					{
						label: "Variance",
						value: moneyLabel(numbers.unexplainedVarianceMinor, numbers.settledCurrency),
						tone: numbers.unexplainedVarianceMinor !== 0 ? ("warn" as Tone) : ("ok" as Tone),
					},
				].map((item) => (
					<div key={item.label} className="console-inset min-w-0 rounded-lg px-3 py-2.5">
						<div className="console-label">{item.label}</div>
						<div className={`mt-1 truncate font-mono text-[13px] font-semibold ${item.tone ? TONE[item.tone].text : "text-[var(--console-ink)]"}`}>
							{item.value}
						</div>
					</div>
				))}
			</div>
			{verdict.humanOverrideNote ? (
				<div className="mt-2 flex items-start gap-1.5 text-[10px] text-[var(--console-muted)]">
					<Info className="mt-0.5 h-3 w-3 shrink-0" />
					<span>{verdict.humanOverrideNote}</span>
				</div>
			) : null}
		</section>
	)
}

function CopyButton({ text }: { text: string }) {
	const [copied, setCopied] = useState(false)
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(text)
			setCopied(true)
			window.setTimeout(() => setCopied(false), 1400)
		} catch {
			// Clipboard access is optional.
		}
	}
	return (
		<button
			type="button"
			onClick={() => void copy()}
			className="inline-flex h-6 items-center gap-1 rounded border border-[var(--console-line)] bg-[var(--console-panel)] px-1.5 text-[9px] font-semibold text-[var(--console-faint)] transition-colors hover:text-[var(--console-ink)]"
		>
			{copied ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
			{copied ? "Copied" : "Copy"}
		</button>
	)
}

function EvidenceDrawer({ argsJson, resultJson }: { argsJson?: string; resultJson?: string }) {
	const [tab, setTab] = useState<"input" | "output">(resultJson ? "output" : "input")
	const payload = tab === "input" ? argsJson : resultJson
	return (
		<div className="mt-1.5 rounded-lg border border-[var(--console-line)] bg-[var(--console-inset)]">
			<div className="flex items-center gap-1 border-b border-[var(--console-line)] px-1.5 py-1">
				{(["input", "output"] as const).map((value) => (
					<button
						key={value}
						type="button"
						onClick={() => setTab(value)}
						className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] transition-colors ${
							tab === value
								? "bg-[var(--console-panel-2)] text-[var(--console-ink)]"
								: "text-[var(--console-faint)] hover:text-[var(--console-muted)]"
						}`}
					>
						{value}
					</button>
				))}
				<span className="ml-auto">
					<CopyButton text={payload ?? ""} />
				</span>
			</div>
			<pre className="max-h-64 overflow-auto p-2 font-mono text-[9.5px] leading-relaxed text-[var(--console-muted)]">
				{prettyJson(payload)}
			</pre>
		</div>
	)
}

function TimelineRow({
	item,
	expanded,
	onToggle,
	startedAt,
}: {
	item: TimelineItem
	expanded: boolean
	onToggle: () => void
	startedAt: number
}) {
	const [messageExpanded, setMessageExpanded] = useState(false)

	if (item.kind === "phase") {
		return (
			<div className="relative my-1 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[var(--console-line)] bg-[var(--console-panel-2)] px-2.5 py-1.5">
				<GitBranch className="h-3 w-3 shrink-0 text-[var(--console-accent)]" />
				<span className="font-mono text-[9px] text-[var(--console-faint)]">{formatClockTime(item.at)}</span>
				<span className="text-[9.5px] font-bold uppercase tracking-[0.1em] text-[var(--console-accent)]">{item.label}</span>
				{item.detail ? <span className="min-w-0 truncate text-[10px] text-[var(--console-muted)]">— {item.detail}</span> : null}
			</div>
		)
	}

	if (item.kind === "message") {
		const style = TONE[item.tone]
		const long = item.text.length > 260
		return (
			<div className="relative pl-6">
				<span className="absolute left-[8px] top-0 h-full w-px bg-[var(--console-line)]" />
				<span className={`absolute left-[2px] top-2 flex h-[13px] w-[13px] items-center justify-center rounded-full border ${style.border} ${style.soft}`}>
					<span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
				</span>
				<div className="rounded-lg px-1.5 py-1.5 transition-colors hover:bg-[var(--console-panel-2)]">
					<div className="flex flex-wrap items-center gap-1.5">
						{item.agent ? <AgentChip agent={item.agent} /> : null}
						<span className="text-[10.5px] font-semibold text-[var(--console-ink)]">{item.title}</span>
						{item.tag ? <ToneTag tone={item.tone}>{item.tag}</ToneTag> : null}
						<span className="ml-auto font-mono text-[9px] text-[var(--console-faint)]" title={`+${relativeRunTime(item.at, startedAt)} from run start`}>
							{formatClockTime(item.at)}
						</span>
					</div>
					<MarkdownContent
						markdown={item.text}
						className={`mt-0.5 text-[10.5px] leading-snug text-[var(--console-muted)] ${long && !messageExpanded ? "max-h-[4.5em] overflow-hidden" : ""}`}
					/>
					{long ? (
						<button
							type="button"
							onClick={() => setMessageExpanded((value) => !value)}
							className="mt-0.5 text-[9px] font-semibold text-[var(--console-accent)] hover:underline"
						>
							{messageExpanded ? "Show less" : "Show full message"}
						</button>
					) : null}
				</div>
			</div>
		)
	}

	return (
		<div className="relative pl-6">
			<span className="absolute left-[8px] top-0 h-full w-px bg-[var(--console-line)]" />
			<span className="absolute left-[2px] top-2 flex h-[13px] w-[13px] items-center justify-center rounded-full border border-[var(--console-line-strong)] bg-[var(--console-panel-2)] text-[var(--console-faint)]">
				<Zap className="h-2 w-2" />
			</span>
			<div className="rounded-lg transition-colors hover:bg-[var(--console-panel-2)]">
				<button type="button" onClick={onToggle} className="flex w-full items-start gap-2 px-1.5 py-1.5 text-left">
					<div className="min-w-0 flex-1">
						<div className="flex flex-wrap items-center gap-1.5">
							<span className="text-[10.5px] font-semibold text-[var(--console-ink)]">{item.label}</span>
							<AgentChip agent={item.agent} />
							<ToneTag tone={item.tone}>{item.status}</ToneTag>
							{item.durationMs !== undefined ? (
								<span className="font-mono text-[9px] text-[var(--console-faint)]">{formatDuration(item.durationMs)}</span>
							) : null}
							<span className="ml-auto font-mono text-[9px] text-[var(--console-faint)]" title={`+${relativeRunTime(item.at, startedAt)} from run start`}>
								{formatClockTime(item.at)}
							</span>
						</div>
						<MarkdownContent
							markdown={item.summary}
							variant="compact"
							className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-[var(--console-muted)]"
						/>
					</div>
					<ChevronDown className={`mt-0.5 h-3 w-3 shrink-0 text-[var(--console-faint)] transition-transform duration-300 ease-in-out motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} />
				</button>
				<div
					aria-hidden={!expanded}
					className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
				>
					<div className="min-h-0 overflow-hidden">
						<div className="px-1.5 pb-1.5">
						<EvidenceDrawer argsJson={item.argsJson} resultJson={item.resultJson} />
						</div>
					</div>
				</div>
			</div>
		</div>
	)
}

function StreamPanel({
	entry,
	timeline,
	agentFilter,
	onAgentFilterChange,
	expandedTools,
	onExpandedToolsChange,
	traceCases,
	onTraceCaseChange,
}: {
	entry: CaseStreamEntry
	timeline: TimelineItem[]
	agentFilter: AgentFilter
	onAgentFilterChange: (filter: AgentFilter) => void
	expandedTools: Record<string, boolean>
	onExpandedToolsChange: Dispatch<SetStateAction<Record<string, boolean>>>
	traceCases?: CaseStreamEntry[]
	onTraceCaseChange?: (caseId: string) => void
}) {
	const visible = timeline.filter((item) => item.kind === "phase" || agentFilter === "all" || item.agent === agentFilter)
	const filterBarRef = useRef<HTMLDivElement>(null)
	const casePickerRef = useRef<HTMLDivElement>(null)
	const filterButtonRefs = useRef(new Map<AgentFilter, HTMLButtonElement>())
	const [filterIndicator, setFilterIndicator] = useState({ left: 0, top: 0, width: 0, height: 0 })
	const [casePickerOpen, setCasePickerOpen] = useState(false)
	const [caseSearch, setCaseSearch] = useState("")
	const toolIds = timeline.flatMap((item) => (item.kind === "tool" ? [item.callId] : []))
	const allExpanded = toolIds.length > 0 && toolIds.every((id) => expandedTools[id])
	const counts = useMemo(() => {
		const result: Record<AgentFilter, number> = {
			all: 0,
			auditor: 0,
			terms: 0,
			fx: 0,
			wire: 0,
			anomaly: 0,
		}
		for (const item of timeline) {
			if (item.kind === "phase") continue
			result.all += 1
			if (item.agent) result[item.agent] += 1
		}
		return result
	}, [timeline])
	useEffect(() => {
		const bar = filterBarRef.current
		if (!bar) return
		const updateIndicator = () => {
			const button = filterButtonRefs.current.get(agentFilter)
			if (!button) return
			setFilterIndicator({ left: button.offsetLeft, top: button.offsetTop, width: button.offsetWidth, height: button.offsetHeight })
		}
		updateIndicator()
		const observer = new ResizeObserver(updateIndicator)
		observer.observe(bar)
		for (const button of filterButtonRefs.current.values()) observer.observe(button)
		return () => observer.disconnect()
	}, [agentFilter])
	useEffect(() => {
		if (!casePickerOpen) return
		const onPointerDown = (event: PointerEvent) => {
			if (event.target instanceof Node && !casePickerRef.current?.contains(event.target)) setCasePickerOpen(false)
		}
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") setCasePickerOpen(false)
		}
		document.addEventListener("pointerdown", onPointerDown)
		document.addEventListener("keydown", onKeyDown)
		return () => {
			document.removeEventListener("pointerdown", onPointerDown)
			document.removeEventListener("keydown", onKeyDown)
		}
	}, [casePickerOpen])
	const matchingTraceCases = (traceCases ?? []).filter((item) =>
		`${item.caseId} ${item.title}`.toLowerCase().includes(caseSearch.trim().toLowerCase()),
	)
	const selectedTraceCase = traceCases?.find((item) => item.caseId === entry.caseId)

	const toggleAll = () => {
		if (allExpanded) {
			onExpandedToolsChange({})
			return
		}
		const next: Record<string, boolean> = {}
		for (const id of toolIds) next[id] = true
		onExpandedToolsChange(next)
	}

	return (
		<section className="console-panel flex h-full min-h-0 flex-col overflow-hidden rounded-xl">
			<div className="relative flex flex-wrap items-center gap-2 border-b border-[var(--console-line)] px-3 py-2">
				<div className="flex items-center gap-2">
					<Activity className="h-3.5 w-3.5 text-[var(--console-accent)]" />
					<span className="console-label">Run trace</span>
					<span className="font-mono text-[9.5px] text-[var(--console-faint)]">{counts.all} signals</span>
				</div>
				<div className="ml-auto flex items-center gap-1.5">
					{traceCases && traceCases.length > 1 && onTraceCaseChange && (
						<div ref={casePickerRef} className="relative min-w-0">
							<button
								type="button"
								aria-label={`Choose trace case. Current case: ${entry.caseId}`}
								aria-haspopup="listbox"
								aria-expanded={casePickerOpen}
								onClick={() => setCasePickerOpen((open) => !open)}
								title={`${selectedTraceCase?.title ?? entry.caseId} · ${entry.caseId}`}
								className="inline-flex h-8 w-[min(220px,38vw)] items-center gap-2 rounded-lg border border-[var(--console-line)] bg-[var(--console-inset)] px-2.5 text-left text-[10px] font-semibold text-[var(--console-ink)] shadow-sm transition-[border-color,background-color,box-shadow] duration-150 hover:border-[var(--console-line-strong)] hover:bg-[var(--console-panel)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--console-accent-line)]"
							>
								<span className="min-w-0 flex-1 truncate">{selectedTraceCase?.title ?? entry.caseId}</span>
								<ChevronDown className={`h-3.5 w-3.5 shrink-0 text-[var(--console-faint)] transition-transform duration-150 ${casePickerOpen ? "rotate-180" : ""}`} />
							</button>
							{casePickerOpen && (
								<div className="absolute right-0 top-[calc(100%+7px)] z-50 w-[min(340px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[var(--console-line-strong)] bg-[var(--console-panel)] shadow-[0_14px_36px_rgba(0,0,0,0.28)] ring-1 ring-black/5">
									<div className="border-b border-[var(--console-line)] p-2.5">
										<div className="mb-2 flex items-center justify-between px-0.5">
											<span className="console-label">Choose trace case</span>
											<span className="font-mono text-[9px] text-[var(--console-faint)]">{traceCases.length} saved</span>
										</div>
										<div className="flex h-8 items-center gap-2 rounded-md border border-[var(--console-line)] bg-[var(--console-inset)] px-2.5 focus-within:border-[var(--console-accent-line)]">
											<Search className="h-3.5 w-3.5 shrink-0 text-[var(--console-faint)]" />
											<input
												autoFocus
												type="search"
												value={caseSearch}
												onChange={(event) => setCaseSearch(event.target.value)}
												placeholder="Search case ID or title"
												aria-label="Search trace cases"
												className="min-w-0 flex-1 bg-transparent text-[10px] text-[var(--console-ink)] outline-none placeholder:text-[var(--console-faint)]"
											/>
										</div>
									</div>
									<div role="listbox" aria-label="Saved trace cases" className="max-h-[min(52vh,18rem)] overflow-y-auto p-1.5">
										{matchingTraceCases.length > 0 ? matchingTraceCases.map((item) => {
											const selected = item.caseId === entry.caseId
											return (
												<button
													key={item.caseId}
													type="button"
													role="option"
													aria-selected={selected}
													onClick={() => {
														onTraceCaseChange(item.caseId)
														setCasePickerOpen(false)
														setCaseSearch("")
													}}
													className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--console-accent-line)] ${selected ? "bg-[var(--console-accent-soft)]" : "hover:bg-[var(--console-inset)]"}`}
												>
													<span className={`h-1.5 w-1.5 shrink-0 rounded-full ${selected ? "bg-[var(--console-accent)]" : "bg-[var(--console-line-strong)]"}`} />
													<span className="min-w-0 flex-1">
														<span className={`block truncate text-[10px] font-semibold ${selected ? "text-[var(--console-accent)]" : "text-[var(--console-ink)]"}`}>{item.title || item.caseId}</span>
														<span className="mt-0.5 block truncate font-mono text-[9px] text-[var(--console-faint)]">{item.caseId}</span>
													</span>
													{item.caseId === traceCases[0]?.caseId && <span className="shrink-0 rounded-md border border-[var(--console-line)] px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-[var(--console-faint)]">Latest</span>}
													{selected && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--console-accent)]" />}
												</button>
											)
										}) : (
											<div className="px-3 py-5 text-center text-[10px] text-[var(--console-faint)]">No cases match that search.</div>
										)}
									</div>
								</div>
							)}
						</div>
					)}
					<ConsoleButton variant="ghost" onClick={toggleAll} title={allExpanded ? "Collapse every tool payload" : "Expand every tool payload"}>
						{allExpanded ? "Collapse payloads" : "Expand payloads"}
					</ConsoleButton>
				</div>
			</div>

			<div className="border-b border-[var(--console-line)] px-2.5 py-1.5">
				<div ref={filterBarRef} role="group" aria-label="Filter run trace by agent" className="relative flex flex-wrap gap-1 rounded-lg border border-[var(--console-line)] bg-[var(--console-inset)] p-1">
					<div
						aria-hidden="true"
						className="pointer-events-none absolute left-0 top-0 z-0 rounded-md border border-[var(--console-accent-line)] bg-[var(--console-accent-soft)] shadow-[0_1px_4px_var(--console-accent-line)] transition-[transform,width,height] duration-300 ease-out"
						style={{ width: filterIndicator.width, height: filterIndicator.height, transform: `translate(${filterIndicator.left}px, ${filterIndicator.top}px)`, opacity: filterIndicator.width ? 1 : 0 }}
					/>
					{(["all", ...AGENT_ORDER] as AgentFilter[]).map((filter) => {
						const active = agentFilter === filter
						const label = filter === "all" ? "All" : AGENT_META[filter].short
						const count = counts[filter]
						return (
							<button
								key={filter}
								ref={(node) => {
									if (node) filterButtonRefs.current.set(filter, node)
									else filterButtonRefs.current.delete(filter)
								}}
								type="button"
								onClick={() => onAgentFilterChange(filter)}
								aria-pressed={active}
								className={`relative z-10 inline-flex items-center gap-1 rounded-md border border-transparent px-2 py-1 text-[9px] font-bold uppercase tracking-[0.06em] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--console-accent-line)] ${
									active ? "text-[var(--console-accent)]" : "text-[var(--console-faint)] hover:text-[var(--console-muted)]"
								}`}
							>
								{label}
								<span className="font-mono text-[8.5px] opacity-75">{count}</span>
							</button>
						)
					})}
				</div>
			</div>

			<div className="min-h-0 flex-1 overflow-y-auto px-2 py-1.5">
				{visible.length === 0 ? (
					<div className="console-inset flex items-center gap-2 rounded-lg px-3 py-4 text-[10.5px] text-[var(--console-faint)]">
						<Clock className="h-3.5 w-3.5" />
						{entry.events.length === 0
							? "Trace events will appear as the lead agent starts planning."
							: "No signals match this agent filter yet."}
					</div>
				) : (
					visible.map((item) => (
						<TimelineRow
							key={item.id}
							item={item}
							expanded={item.kind === "tool" ? Boolean(expandedTools[item.callId]) : false}
							onToggle={() => {
								if (item.kind !== "tool") return
								onExpandedToolsChange((previous) => ({ ...previous, [item.callId]: !previous[item.callId] }))
							}}
							startedAt={entry.startedAt}
						/>
					))
				)}
			</div>
		</section>
	)
}

function RadarGraphic() {
	return (
		<div className="relative mx-auto h-44 w-44 shrink-0">
			<div className="absolute inset-0 rounded-full border border-[var(--console-line)]" />
			<div className="absolute inset-5 rounded-full border border-[var(--console-line)]" />
			<div className="absolute inset-10 rounded-full border border-[var(--console-line)]" />
			<div
				className="console-orbit absolute inset-0 rounded-full"
				style={{ background: "conic-gradient(from 0deg, transparent 0deg, var(--console-accent-soft) 38deg, transparent 76deg)" }}
			/>
			<div className="console-orbit absolute inset-0">
				<span className="absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[var(--console-accent)]" />
			</div>
			<div className="console-orbit-reverse absolute inset-5">
				<span className="absolute left-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-[var(--console-blue)]" />
			</div>
			<div className="absolute inset-0 m-auto flex h-14 w-14 items-center justify-center rounded-full border border-[var(--console-accent-line)] bg-[var(--console-accent-soft)] text-[var(--console-accent)]">
				<Radar className="h-6 w-6" />
			</div>
			<span className="absolute inset-x-0 bottom-1 text-center font-mono text-[8.5px] uppercase tracking-[0.14em] text-[var(--console-faint)]">
				Awaiting signal
			</span>
		</div>
	)
}

function EmptyRunState({
	providerReady,
	providerLabel,
	queueStats,
	caseCount,
	onUploadRequest,
	onConfigureProvider,
}: {
	providerReady: boolean
	providerLabel: string
	queueStats: QueueStats
	caseCount: number
	onUploadRequest: () => void
	onConfigureProvider: () => void
}) {
	return (
		<div className="console-panel relative overflow-hidden rounded-xl">
			<div className="console-scanline pointer-events-none absolute inset-0 opacity-40" />
			<div className="relative grid gap-5 p-4 md:grid-cols-[190px_minmax(0,1fr)] md:items-center md:p-6">
				<RadarGraphic />
				<div className="min-w-0">
					<div className="console-label">Standby</div>
					<h2 className="mt-1 text-[17px] font-semibold tracking-tight text-[var(--console-ink)]">
						{caseCount > 0 ? "Select a case to open its run" : "No audit in flight"}
					</h2>
					<p className="mt-1 max-w-[62ch] text-[11px] leading-relaxed text-[var(--console-muted)]">
						{caseCount > 0
							? "The queue above holds ingested settlement cases. Pick one to inspect the lead agent, specialists, money math, and evidence trail."
							: "Runs start automatically when a source lands through upload, webhook, or the hot folder. A queued or failed case can also be launched manually from the command deck."}
					</p>
					<div className="mt-3 grid gap-1.5 sm:grid-cols-2">
						<div className="console-inset rounded-lg px-2.5 py-2">
							<div className="flex items-center gap-1.5">
								<Zap className="h-3 w-3 text-[var(--console-accent)]" />
								<span className="console-label">Automatic trigger</span>
							</div>
							<p className="mt-1 text-[10px] leading-snug text-[var(--console-muted)]">
								Ingest a CSV, MT103, PDF, or API payload. The runtime queues and starts the audit immediately.
							</p>
						</div>
						<div className="console-inset rounded-lg px-2.5 py-2">
							<div className="flex items-center gap-1.5">
								<Play className="h-3 w-3 text-[var(--console-blue)]" />
								<span className="console-label">Manual launch</span>
							</div>
							<p className="mt-1 text-[10px] leading-snug text-[var(--console-muted)]">
								Use “Launch audit” on a queued case. Nothing runs twice: active and finalized cases are guarded.
							</p>
						</div>
					</div>
					<div className="mt-3 flex flex-wrap items-center gap-1.5">
						<ConsoleButton variant="primary" onClick={onUploadRequest}>
							<Upload className="h-3 w-3" />
							Ingest source
						</ConsoleButton>
						{!providerReady ? (
							<ConsoleButton variant="outline" onClick={onConfigureProvider}>
								<ShieldCheck className="h-3 w-3" />
								Configure provider
							</ConsoleButton>
						) : null}
						<span className="font-mono text-[9px] text-[var(--console-faint)]">
							{queueStats.waiting} waiting · {queueStats.active} active · {queueStats.done} done
						</span>
					</div>
					<div className="mt-2 flex items-center gap-1.5 text-[9px] text-[var(--console-faint)]">
						<span className={`h-1.5 w-1.5 rounded-full ${providerReady ? "bg-[var(--console-ok)]" : "bg-[var(--console-amber)]"}`} />
						<span className="truncate" title={providerLabel}>
							{providerReady ? providerLabel : "Provider unconfigured — ingestion still works, audits stay queued."}
						</span>
					</div>
				</div>
			</div>
		</div>
	)
}

export function LiveRunConsole({
	entry,
	cases,
	caseOrder,
	activeCaseId,
	onSelectCase,
	sseConnected,
	expandedTools,
	onExpandedToolsChange,
	onResolveBreakpoint,
	reviewActionError,
	onOpenInspector,
	onOpenDispute,
	onUploadRequest,
	onConfigureProvider,
	onRunCase,
	runPending,
	runError,
	providerReady,
	providerLabel,
	queueStats,
	showTrace = true,
	showCaseRail = true,
}: LiveRunConsoleProps) {
	const [now, setNow] = useState(() => Date.now())
	const [agentFilter, setAgentFilter] = useState<AgentFilter>("all")

	useEffect(() => {
		setNow(Date.now())
		const timer = window.setInterval(() => setNow(Date.now()), 1000)
		return () => window.clearInterval(timer)
	}, [])

	useEffect(() => {
		setAgentFilter("all")
	}, [activeCaseId])

	const cards = useMemo(() => deriveAgentCards(entry, now), [entry, now])
	const stages = useMemo(() => deriveRunStages(entry), [entry])
	const timeline = useMemo(() => deriveTimeline(entry), [entry])
	const money = useMemo(() => deriveMoney(entry), [entry])
	const overview = useMemo(() => deriveOverview(entry, cards, now), [entry, cards, now])

	return (
		<div className="console-shell flex min-h-full flex-col overflow-hidden rounded-2xl border border-[var(--console-line)]">
			{showCaseRail && (
				<CaseRail
					cases={cases}
					caseOrder={caseOrder}
					activeCaseId={activeCaseId}
					onSelectCase={onSelectCase}
					onUploadRequest={onUploadRequest}
					queueStats={queueStats}
				/>
			)}
			<div className="space-y-2.5 p-2.5 md:p-3.5">
				{entry ? (
					<>
						<CommandDeck
							entry={entry}
							overview={overview}
							cards={cards}
							money={money}
							sseConnected={sseConnected}
							providerReady={providerReady}
							providerLabel={providerLabel}
							queueStats={queueStats}
							runPending={runPending}
							runError={runError}
							onRunCase={onRunCase}
							onOpenInspector={onOpenInspector}
							onOpenDispute={onOpenDispute}
							onConfigureProvider={onConfigureProvider}
						/>
						{entry.pauseCheckpoint && !entry.verdict ? (
							<PauseCheckpointPanel
								checkpoint={entry.pauseCheckpoint}
								caseId={entry.caseId}
								now={now}
								runPending={runPending}
								providerReady={providerReady}
								onResume={onRunCase}
								onConfigureProvider={onConfigureProvider}
							/>
						) : null}
						{entry.pending ? (
							<HumanGate
								pending={entry.pending}
								reviewActionError={reviewActionError}
								onResolve={(decision, reason) =>
									onResolveBreakpoint(entry.pending!.caseId, decision, reason, entry.pending!.approvalId)
								}
							/>
						) : null}
						{entry.verdict ? (
							<VerdictPanel entry={entry} onOpenInspector={onOpenInspector} onOpenDispute={onOpenDispute} />
						) : null}
						<PhaseRail stages={stages} />
						<AgentFleet cards={cards} selected={agentFilter} onSelect={(agent) => setAgentFilter((previous) => (previous === agent ? "all" : agent))} />
						{showTrace && (
							<StreamPanel
								entry={entry}
								timeline={timeline}
								agentFilter={agentFilter}
								onAgentFilterChange={setAgentFilter}
								expandedTools={expandedTools}
								onExpandedToolsChange={onExpandedToolsChange}
							/>
						)}
					</>
				) : (
					<EmptyRunState
						providerReady={providerReady}
						providerLabel={providerLabel}
						queueStats={queueStats}
						caseCount={Object.keys(cases).length}
						onUploadRequest={onUploadRequest}
						onConfigureProvider={onConfigureProvider}
					/>
				)}
			</div>
		</div>
	)
}

export function CaseQueuePanel({
	cases,
	caseOrder,
	activeCaseId,
	onSelectCase,
	onUploadRequest,
	queueStats,
}: {
	cases: Record<string, CaseStreamEntry>
	caseOrder?: string[]
	activeCaseId: string | null
	onSelectCase: (caseId: string) => void
	onUploadRequest: () => void
	queueStats: QueueStats
}) {
	const ids = caseOrder?.length ? caseOrder.filter((id) => cases[id]) : Object.keys(cases)
	return (
		<div className="queue-surface p-3 space-y-2.5">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<Activity className="h-3.5 w-3.5 text-[var(--console-accent)]" />
					<span className="console-label">Case Queue</span>
					<span className="font-mono text-[10px] text-[var(--console-faint)]">
						{ids.length} total · {queueStats.active} active · {queueStats.waiting} wait
					</span>
				</div>
				<ConsoleButton variant="outline" onClick={onUploadRequest} title="Ingest a new settlement source">
					<Upload className="h-3 w-3" />
					Ingest source
				</ConsoleButton>
			</div>
			{ids.length === 0 ? (
				<div className="console-inset flex items-center gap-2 rounded-xl px-3.5 py-4 text-xs text-[var(--console-faint)]">
					<Clock className="h-3.5 w-3.5" />
					<span>No cases in queue yet. Drop a file or click Ingest source to start.</span>
				</div>
			) : (
				<div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
					{ids.map((caseId) => {
						const item = cases[caseId]
						const status = caseStatus(item)
						const active = caseId === activeCaseId
						return (
							<button
								key={caseId}
								type="button"
								onClick={() => onSelectCase(caseId)}
								className={`console-touch flex items-start gap-2.5 rounded-xl border p-2.5 text-left ${
									active
										? "border-[var(--console-accent-line)] bg-[var(--console-accent-soft)] shadow-sm"
										: "border-[var(--console-line)] bg-[var(--console-panel)] hover:border-[var(--console-line-strong)]"
								}`}
							>
								<span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE[status.tone].dot}`} />
								<div className="min-w-0 flex-1">
									<div className="flex items-center justify-between gap-2">
										<span className="truncate font-mono text-[11px] font-bold text-[var(--console-ink)]">
											{caseId}
										</span>
										<span className={`shrink-0 text-[9px] font-bold uppercase tracking-[0.08em] ${TONE[status.tone].text}`}>
											{status.label}
										</span>
									</div>
									<div className="mt-0.5 truncate text-[11px] text-[var(--console-muted)]">
										{item?.title ?? "Waiting for case details"}
									</div>
								</div>
							</button>
						)
					})}
				</div>
			)}
		</div>
	)
}

export function RunTracePanel({
	entry,
	traceCases,
	onTraceCaseChange,
	expandedTools,
	onExpandedToolsChange,
}: {
	entry: CaseStreamEntry | null
	traceCases: CaseStreamEntry[]
	onTraceCaseChange: (caseId: string) => void
	expandedTools: Record<string, boolean>
	onExpandedToolsChange: Dispatch<SetStateAction<Record<string, boolean>>>
}) {
	const [agentFilter, setAgentFilter] = useState<AgentFilter>("all")
	const timeline = useMemo(() => (entry ? deriveTimeline(entry) : []), [entry])

	useEffect(() => {
		setAgentFilter("all")
	}, [entry?.caseId])

	if (!entry) {
		return (
			<div className="flex h-full items-center gap-2 px-3 py-4 text-xs text-[#81949a]">
				<Activity className="h-3.5 w-3.5 text-[#62e1c3]" />
				<span>Select or ingest a settlement case to inspect its Run Trace signals.</span>
			</div>
		)
	}

	return (
		<div className="console-shell h-full min-h-0 p-2">
			<StreamPanel
				entry={entry}
				timeline={timeline}
				agentFilter={agentFilter}
				onAgentFilterChange={setAgentFilter}
				expandedTools={expandedTools}
				onExpandedToolsChange={onExpandedToolsChange}
				traceCases={traceCases}
				onTraceCaseChange={onTraceCaseChange}
			/>
		</div>
	)
}
