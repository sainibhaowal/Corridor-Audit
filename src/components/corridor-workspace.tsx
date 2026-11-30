"use client"

import {
	Activity,
	ArrowUpRight,
	BarChart3,
	Check,
	Database,
	Download,
	FileUp,
	LogOut,
	Moon,
	PanelLeftClose,
	PanelLeftOpen,
	PanelRightClose,
	PanelRightOpen,
	Play,
	Settings,
	Square,
	Sun,
	TerminalSquare,
	X,
} from "lucide-react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { MarkdownContent } from "@/components/markdown-content"
import { SelectBox } from "@/components/ui/select-box"
import { AuthLogout } from "@/components/auth-logout"
import type {
	AnomalyAssessment,
	AuditVerdict,
	CasePauseCheckpoint,
	FxAssessment,
	PendingBreakpointDecision,
	SettlementCase,
	TermsAssessment,
	TrajectoryEvent,
	WireAssessment,
} from "@/core/types"
import { BUILD_PROVENANCE, formatBuildLabel } from "@/core/build-info"
import { cn } from "@/lib/utils"
import { applyThemeWithWave } from "@/lib/theme-wave"
import { persistThemePreference, type ThemePreference } from "@/lib/theme-preference"
import { BrandLogo } from "./brand-logo"
import { WorkspaceRecoveryOverlay, type WorkspaceRecoveryStage } from "./workspace-recovery-overlay"
import { getInitials, type LocalUserProfile } from "./user-profile-modal"
import { CaseInspectorModal } from "./case-inspector-modal"
import { CorridorSummaryView } from "./corridor-summary-view"
import {
	type AgentRunState,
	type CaseStreamEntry,
	fmtClientMoney,
	formatModelDisplayName,
	type LedgerLogItem,
	type OverlapSignal,
	type ProviderStatus,
	type QueueStats,
	verdictBadgeVariant,
	verdictStatusLabel,
} from "./corridor-types"
import { InboundSourcesView } from "./inbound-sources-view"
import { CaseQueuePanel, LiveRunConsole, RunTracePanel } from "./live-run-console"
import { RawVaultView } from "./raw-vault-view"
import { type SettingsSection, SettingsView } from "./settings-view"
import { type RuntimeConsoleEvent, WorkbenchTerminal } from "./workbench-terminal"
import {
	type WorkspaceView,
	workspaceLocationFromPath,
	workspacePath,
} from "./workspace-routes"

type RightTab = "cases" | "artifacts" | "ledger"
type ModalTab = "ledger" | "technical" | "letter" | "preview" | "trace"
type ColorTheme = "dark" | "light"

function createEmptyCase(caseId: string): CaseStreamEntry {
	return {
		caseId,
		title: caseId,
		corridor: "",
		startedAt: Date.now(),
		expectedRoles: [],
		phase: "Awaiting lead planning",
		agents: {},
		events: [],
		overlaps: [],
		pending: null,
		verdict: null,
		technical: null,
	}
}

function createEmptyAgent(name: string): AgentRunState {
	return {
		name,
		status: "idle",
		startedAt: Date.now(),
		segments: [],
		elapsed: "0.0s",
		thinking: false,
		reasoning: "",
		streamText: "",
		finalText: "",
		tools: {},
	}
}

function mergeTrajectoryEvents(existing: TrajectoryEvent[], incoming: TrajectoryEvent[]): TrajectoryEvent[] {
	const events = new Map(existing.map((event) => [event.id, event]))
	for (const event of incoming) events.set(event.id, event)
	return [...events.values()].sort((a, b) => {
		if (a.sequence !== undefined && b.sequence !== undefined) return a.sequence - b.sequence
		return Date.parse(a.timestamp) - Date.parse(b.timestamp)
	})
}

export function CorridorWorkspace({
	initialTheme = "dark",
	initialView,
	initialSettingsSection,
}: {
	initialTheme?: ThemePreference
	initialView?: WorkspaceView
	initialSettingsSection?: SettingsSection
}) {
	const router = useRouter()
	const pathname = usePathname()
	const routeLocation = workspaceLocationFromPath(pathname)
	const [theme, setTheme] = useState<ColorTheme>(initialTheme)
	const [recoveryStage, setRecoveryStage] = useState<WorkspaceRecoveryStage>("connecting")
	const [recoveryOverlayVisible, setRecoveryOverlayVisible] = useState(true)
	const themeToggleRef = useRef<HTMLButtonElement>(null)
	const [view, setView] = useState<WorkspaceView>(initialView ?? routeLocation?.view ?? "stream")
	const [rightTab, setRightTab] = useState<RightTab>("cases")
	const [casesMap, setCasesMap] = useState<Record<string, CaseStreamEntry>>({})
	const [caseOrder, setCaseOrder] = useState<string[]>([])
	const [activeCaseId, setActiveCaseId] = useState<string | null>(null)
	const [selectedTraceCaseId, setSelectedTraceCaseId] = useState<string | null>(null)
	const [verdicts, setVerdicts] = useState<AuditVerdict[]>([])
	const [ledgerEvents, setLedgerEvents] = useState<LedgerLogItem[]>([])
	const [queueStats, setQueueStats] = useState<QueueStats>({
		waiting: 0,
		active: 0,
		done: 0,
		failed: 0,
	})
	const [provider, setProvider] = useState<ProviderStatus>({
		provider: "nvidia",
		label: "NVIDIA NIM ($0 Free Credits)",
		modelName: "nvidia/nemotron-3.5-super-vl-120b-a12b",
		hasKey: false,
		mode: "unconfigured",
	})
	const [breakpointMode, setBreakpointMode] = useState<"risk_only" | "step_tool">("risk_only")
	const [sseConnected, setSseConnected] = useState(true)
	const [leftCollapsed, setLeftCollapsed] = useState(false)
	const [rightCollapsed, setRightCollapsed] = useState(false)
	const [rightDrawerOpen, setRightDrawerOpen] = useState(false)
	const [terminalOpen, setTerminalOpen] = useState(true)
	const [bottomTab, setBottomTab] = useState<"terminal" | "trace" | "queue">("terminal")
	const [terminalHeight, setTerminalHeight] = useState(420)
	const [terminalEvents, setTerminalEvents] = useState<RuntimeConsoleEvent[]>([])
	const [reviewActionError, setReviewActionError] = useState<string | null>(null)
	const [runPending, setRunPending] = useState(false)
	const [runError, setRunError] = useState<string | null>(null)

	useLayoutEffect(() => {
		// The pre-hydration script may migrate a legacy localStorage value into the cookie.
		const resolvedTheme: ColorTheme = document.documentElement.dataset.theme === "light" ? "light" : "dark"
		if (resolvedTheme !== theme) setTheme(resolvedTheme)
	}, [theme])

	const toggleTheme = () => {
		const nextTheme: ColorTheme = theme === "dark" ? "light" : "dark"
		const root = document.documentElement
		const toggleBounds = themeToggleRef.current?.getBoundingClientRect()
		if (toggleBounds) {
			root.style.setProperty("--theme-origin-x", `${toggleBounds.left + toggleBounds.width / 2}px`)
			root.style.setProperty("--theme-origin-y", `${toggleBounds.top + toggleBounds.height / 2}px`)
		}

		const applyTheme = () => {
			root.dataset.theme = nextTheme
			persistThemePreference(nextTheme)
			setTheme(nextTheme)
		}
		applyThemeWithWave(root, applyTheme)
	}

	const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({})

	const [modalCaseId, setModalCaseId] = useState<string | null>(null)
	const [modalTab, setModalTab] = useState<ModalTab>("ledger")
	const [providerModalOpen, setProviderModalOpen] = useState(false)
	const [localUser, setLocalUser] = useState<LocalUserProfile | null>(null)
	const [settingsSection, setSettingsSection] = useState<SettingsSection>(initialSettingsSection ?? routeLocation?.settingsSection ?? "providers")

	const navigateToView = useCallback((nextView: WorkspaceView, nextSettingsSection?: SettingsSection) => {
		const section = nextView === "settings" ? nextSettingsSection ?? settingsSection : undefined
		setView(nextView)
		if (section) setSettingsSection(section)
		const destination = workspacePath({ view: nextView, settingsSection: section })
		if (pathname !== destination) router.push(destination, { scroll: false })
	}, [pathname, router, settingsSection])

	useEffect(() => {
		const location = workspaceLocationFromPath(pathname)
		if (!location) return
		setView(location.view)
		if (location.settingsSection) setSettingsSection(location.settingsSection)
	}, [pathname])

	useEffect(() => {
		fetch("/api/profile", { cache: "no-store" })
			.then((r) => (r.ok ? r.json() : null))
			.then((json: { user?: LocalUserProfile } | null) => {
				if (json?.user) setLocalUser(json.user)
			})
			.catch(() => undefined)
	}, [])

	const quickFileInputRef = useRef<HTMLInputElement | null>(null)
	const [sidebarDragging, setSidebarDragging] = useState(false)
	const [quickUploadStage, setQuickUploadStage] = useState<"idle" | "uploading" | "processing" | "ingested" | "error">("idle")
	const [quickUploadLabel, setQuickUploadLabel] = useState<string>("")
	const [topToast, setTopToast] = useState<{ title: string; subtitle: string; kind: "ok" | "error" } | null>(null)

	const handleQuickUploadFile = useCallback(async (file: File) => {
		try {
			setQuickUploadStage("uploading")
			setQuickUploadLabel(`Uploading ${file.name}...`)
			let payload: Record<string, unknown>
			const lowerName = file.name.toLowerCase()
			if (lowerName.endsWith(".pdf") || /\.(png|jpe?g|webp)$/.test(lowerName)) {
				const buf = await file.arrayBuffer()
				const bytes = new Uint8Array(buf)
				let binary = ""
				for (let i = 0; i < bytes.length; i += 0x8000) {
					binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
				}
				payload = { filename: file.name, base64: btoa(binary), format: lowerName.endsWith(".pdf") ? "pdf" : "image" }
			} else {
				payload = { filename: file.name, content: await file.text(), format: "auto" }
			}
			setQuickUploadStage("processing")
			setQuickUploadLabel("Processing & indexing to Raw Vault...")
			const res = await fetch("/api/audit/upload", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			})
			const json = (await res.json().catch(() => ({}))) as { error?: string; queuedCount?: number; duplicate?: boolean; caseIds?: string[] }
			if (!res.ok) throw new Error(json.error || `Upload failed (HTTP ${res.status})`)
			if (json.duplicate) {
				const existingCount = json.caseIds?.length ?? 0
				setQuickUploadStage("ingested")
				setQuickUploadLabel(`Already ingested · ${existingCount} existing case${existingCount === 1 ? "" : "s"}`)
				setTopToast({
					title: `${file.name} already in Raw Data Vault`,
					subtitle: `Skipped duplicate processing (${existingCount} existing case${existingCount === 1 ? "" : "s"}).`,
					kind: "ok",
				})
			} else {
				const count = json.queuedCount ?? 1
				setQuickUploadStage("ingested")
				setQuickUploadLabel(`Ingested (${count}) · Live agents running`)
				setTopToast({
					title: `Ingested ${file.name} into Raw Data Vault`,
					subtitle: `Live agent stream is running now (${count} case${count === 1 ? "" : "s"}).`,
					kind: "ok",
				})
			}
			navigateToView("stream")
			if (json.caseIds?.[0]) setActiveCaseId(json.caseIds[0])
			void refreshHistory()
			if (typeof BroadcastChannel !== "undefined") {
				const ch = new BroadcastChannel("corridor-audit-sync")
				ch.postMessage({ type: "sync" })
				ch.close()
			}
			setTimeout(() => setTopToast(null), 6000)
			setTimeout(() => setQuickUploadStage((s) => (s === "ingested" ? "idle" : s)), 8000)
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			setQuickUploadStage("error")
			setQuickUploadLabel(msg)
			setTopToast({ title: "Upload failed", subtitle: msg, kind: "error" })
			setTimeout(() => setTopToast(null), 6000)
		}
	}, [navigateToView])

	const refreshHistory = useCallback(async () => {
		try {
			const res = await fetch("/api/history", { cache: "no-store" })
			if (!res.ok) return
			const data = (await res.json()) as {
				verdicts: AuditVerdict[]
				ledgerEvents: LedgerLogItem[]
				queueStats: QueueStats
				pendingApprovals?: PendingBreakpointDecision[]
				cases: Array<{
					caseId: string
					title: string
					channelLabel?: string
					corridor: string
					rawCase?: SettlementCase
					terms?: TermsAssessment | null
					fx?: FxAssessment | null
					wire?: WireAssessment | null
					anomaly?: AnomalyAssessment | null
					verdict: AuditVerdict | null
					pauseCheckpoint?: CasePauseCheckpoint | null
					trajectory: TrajectoryEvent[]
				}>
			}
			setVerdicts(data.verdicts || [])
			if (data.ledgerEvents) setLedgerEvents(data.ledgerEvents)
			if (data.queueStats) setQueueStats(data.queueStats)

			setCasesMap((prev) => {
				const next = { ...prev }
				for (const item of data.cases || []) {
					const existing = next[item.caseId] || createEmptyCase(item.caseId)
					const agents: Record<string, AgentRunState> = {}
					let startedAt = existing.startedAt
					let expectedRoles = existing.expectedRoles
					let phase = existing.phase
					let pauseCheckpoint: CasePauseCheckpoint | null = item.pauseCheckpoint ?? null
					for (const evt of item.trajectory || []) {
						const at = Date.parse(evt.timestamp)
						const eventAt = Number.isFinite(at) ? at : Date.now()
						if (evt.kind === "case.queued" && Number.isFinite(at)) {
							startedAt = at
							expectedRoles = []
							phase = "Lead planning"
							for (const key of Object.keys(agents)) delete agents[key]
						}
						if (evt.kind === "case.resumed") {
							pauseCheckpoint = item.pauseCheckpoint ?? null
						}
						if (evt.kind === "case.paused") {
							const cp = evt.payload?.checkpoint as CasePauseCheckpoint | undefined
							if (cp) pauseCheckpoint = item.pauseCheckpoint ?? cp
							for (const [name, currentAgent] of Object.entries(agents)) {
								if (currentAgent.status === "running" || currentAgent.status === "queued") {
									agents[name] = {
										...currentAgent,
										status: "paused",
										thinking: false,
										finishedAt: eventAt,
										elapsed: `${Math.max(0, (eventAt - currentAgent.startedAt) / 1000).toFixed(1)}s`,
										segments: currentAgent.segments.map((segment, index) => index === currentAgent.segments.length - 1 && segment.endedAt === undefined ? { ...segment, endedAt: eventAt } : segment),
									}
								}
							}
						}
						const caseInfo = evt.payload?.caseInfo as { expectedRoles?: string[] } | undefined
						if (caseInfo?.expectedRoles) expectedRoles = caseInfo.expectedRoles
						if ((evt.kind === "phase.changed" || evt.kind === "subagents.delegated") && evt.phase) phase = evt.phase
						if (evt.agentName && ["agent.queued", "agent.started", "agent.thinking", "agent.completed", "agent.failed", "breakpoint.paused", "breakpoint.resolved"].includes(evt.kind)) {
							const agent = { ...(agents[evt.agentName] || createEmptyAgent(evt.agentName)) }
							if (evt.kind === "agent.queued") { agent.status = "queued" }
							if (evt.kind === "agent.started" || evt.kind === "agent.thinking") {
								if (evt.kind === "agent.started" || agent.status !== "running") {
									agent.startedAt = eventAt
									agent.segments = [...agent.segments, { startedAt: eventAt }]
								}
								agent.status = "running"
								agent.thinking = evt.kind === "agent.thinking"
								agent.finishedAt = undefined
								agent.error = undefined
								agent.failureSource = undefined
							}
							if (evt.kind === "agent.completed") {
								agent.finishedAt = eventAt
								agent.status = "done"
								agent.thinking = false
								agent.error = undefined
								agent.segments = agent.segments.map((segment, index) => index === agent.segments.length - 1 && segment.endedAt === undefined ? { ...segment, endedAt: eventAt } : segment)
								agent.elapsed = `${Math.max(0, (eventAt - agent.startedAt) / 1000).toFixed(1)}s`
								agent.finalText = evt.text || agent.finalText
							}
							if (evt.kind === "agent.failed") {
								agent.finishedAt = eventAt
								agent.status = "failed"
								agent.thinking = false
								agent.error = evt.text || "The agent stopped before returning a result."
								agent.failureSource = evt.failureSource
								agent.segments = agent.segments.map((segment, index) => index === agent.segments.length - 1 && segment.endedAt === undefined ? { ...segment, endedAt: eventAt } : segment)
								agent.elapsed = `${Math.max(0, (eventAt - agent.startedAt) / 1000).toFixed(1)}s`
							}
							if (evt.kind === "breakpoint.paused") {
								agent.status = "paused"
								agent.segments = agent.segments.map((segment, index) => index === agent.segments.length - 1 && segment.endedAt === undefined ? { ...segment, endedAt: eventAt } : segment)
							}
							if (evt.kind === "breakpoint.resolved") {
								agent.status = "running"
								agent.segments = [...agent.segments, { startedAt: eventAt }]
							}
							agents[evt.agentName] = agent
						}
						if (evt.kind === "agent.failed" || evt.kind === "error") {
							for (const [name, currentAgent] of Object.entries(agents)) {
								if (name === evt.agentName) continue
								if (currentAgent.status === "running" || currentAgent.status === "queued" || currentAgent.status === "paused") {
									agents[name] = {
										...currentAgent,
										status: "failed",
										thinking: false,
										finishedAt: eventAt,
										elapsed: `${Math.max(0, (eventAt - currentAgent.startedAt) / 1000).toFixed(1)}s`,
										error: currentAgent.error || evt.text || "Stopped because the run failed.",
									}
								}
							}
						}
						if ((evt.kind === "tool.started" || evt.kind === "tool.completed") && evt.agentName && evt.callId) {
							const a = { ...(agents[evt.agentName] || createEmptyAgent(evt.agentName)) }
							a.tools = {
								...a.tools,
								[evt.callId]: {
									callId: evt.callId,
									toolName: evt.toolName || a.tools[evt.callId]?.toolName || "tool",
									status: evt.kind === "tool.completed" ? evt.status || "ok" : a.tools[evt.callId]?.status || "running",
									durationMs: evt.durationMs ?? a.tools[evt.callId]?.durationMs ?? (evt.kind === "tool.completed" ? 1 : null),
									argsJson: evt.argsJson || a.tools[evt.callId]?.argsJson,
									resultJson: evt.resultJson || a.tools[evt.callId]?.resultJson,
								},
							}
							agents[evt.agentName] = a
						}
					}
					next[item.caseId] = {
						...existing,
						title: item.title,
						corridor: item.corridor,
						channelLabel: item.channelLabel ?? item.rawCase?.channelLabel,
						phase,
						startedAt,
						expectedRoles,
						verdict: item.verdict,
						pauseCheckpoint: item.verdict ? null : pauseCheckpoint,
						technical: item,
						agents,
						events: mergeTrajectoryEvents(existing.events, item.trajectory || []),
						invoiced: item.rawCase?.invoice?.expectedAmount ?? existing.invoiced,
						settled: item.rawCase?.wire?.settledAmount ?? existing.settled,
						terms: item.terms === undefined ? existing.terms ?? null : item.terms,
						fx: item.fx === undefined ? existing.fx ?? null : item.fx,
						wire: item.wire === undefined ? existing.wire ?? null : item.wire,
						anomaly: item.anomaly === undefined ? existing.anomaly ?? null : item.anomaly,
					}
				}
				const pendingByCase = new Map((data.pendingApprovals || []).map((approval) => [approval.caseId, approval]))
				for (const [caseId, current] of Object.entries(next)) {
					if (current.pending && !pendingByCase.has(caseId)) next[caseId] = { ...current, pending: null }
				}
				for (const approval of pendingByCase.values()) {
					const current = next[approval.caseId] || createEmptyCase(approval.caseId)
					next[approval.caseId] = { ...current, pending: approval }
				}
				return next
			})
			setCaseOrder((prev) => {
				const ids = new Set(prev)
				for (const item of data.cases || []) ids.add(item.caseId)
				return [...ids]
			})
			if (data.cases?.length) {
				setActiveCaseId((curr) => curr ?? data.cases[data.cases.length - 1].caseId)
			}
		} catch {
			// ignore transient network glitches
		}
	}, [])

	const handleRunCase = useCallback(
		async (caseId: string) => {
			setRunPending(true)
			setRunError(null)
			try {
				const response = await fetch(`/api/cases/${encodeURIComponent(caseId)}/run`, { method: "POST" })
				const payload = (await response.json().catch(() => null)) as { error?: string } | null
				if (!response.ok) throw new Error(payload?.error || `Launch failed (HTTP ${response.status}).`)
				setActiveCaseId(caseId)
				void refreshHistory()
			} catch (error) {
				setRunError(error instanceof Error ? error.message : String(error))
			} finally {
				setRunPending(false)
			}
		},
		[refreshHistory],
	)

	useEffect(() => {
		try {
			const saved = JSON.parse(localStorage.getItem("corridor-workbench-layout") || "{}") as {
				leftCollapsed?: boolean
				rightCollapsed?: boolean
				terminalOpen?: boolean
				terminalHeight?: number
			}
			if (window.innerWidth < 1120) {
				setLeftCollapsed(true)
				setRightCollapsed(true)
			} else {
				if (typeof saved.leftCollapsed === "boolean") setLeftCollapsed(saved.leftCollapsed)
				if (typeof saved.rightCollapsed === "boolean") setRightCollapsed(saved.rightCollapsed)
			}
			if (typeof saved.terminalOpen === "boolean") setTerminalOpen(saved.terminalOpen)
			const defaultHeight = Math.round(window.innerHeight * 0.46)
			const maxHeight = Math.max(360, Math.round(window.innerHeight * 0.78))
			if (typeof saved.terminalHeight === "number" && saved.terminalHeight >= 240) {
				setTerminalHeight(Math.max(260, Math.min(maxHeight, saved.terminalHeight)))
			} else {
				// Older layouts saved a 164px default, which made the expanded trace too short.
				setTerminalHeight(Math.min(maxHeight, Math.max(300, defaultHeight)))
			}
		} catch {
			// Use the default workspace layout when browser storage is unavailable.
		}
	}, [])

	useEffect(() => {
		const compactPanels = () => {
			if (window.innerWidth < 1120) {
				setLeftCollapsed(true)
				setRightCollapsed(true)
			}
		}
		window.addEventListener("resize", compactPanels)
		return () => window.removeEventListener("resize", compactPanels)
	}, [])

	useEffect(() => {
		try {
			localStorage.setItem("corridor-workbench-layout", JSON.stringify({ leftCollapsed, rightCollapsed, terminalOpen, terminalHeight }))
		} catch {
			// Layout preferences are optional.
		}
	}, [leftCollapsed, rightCollapsed, terminalOpen, terminalHeight])

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (!(event.ctrlKey || event.metaKey)) return
			if (event.altKey && event.key.toLowerCase() === "b") {
				event.preventDefault()
				setRightCollapsed((value) => !value)
			} else if (!event.altKey && event.key.toLowerCase() === "b") {
				event.preventDefault()
				setLeftCollapsed((value) => !value)
			} else if (!event.altKey && event.key.toLowerCase() === "j") {
				event.preventDefault()
				setTerminalOpen((value) => !value)
			}
		}
		window.addEventListener("keydown", onKeyDown)
		return () => window.removeEventListener("keydown", onKeyDown)
	}, [])

	useEffect(() => {
		let cancelled = false
		void (async () => {
			try {
				const health = (await (await fetch("/api/runtime/status", { cache: "no-store" })).json()) as {
					provider: ProviderStatus
					breakpointMode: "risk_only" | "step_tool"
					queueStats: QueueStats
				}
				if (cancelled) return
				setProvider(health.provider)
				setBreakpointMode(health.breakpointMode)
				setQueueStats(health.queueStats)
			} catch {
				// ignore
			}
			if (!cancelled) setRecoveryStage("recovering")
			await refreshHistory()
			if (!cancelled) {
				setRecoveryStage("ready")
				setRecoveryOverlayVisible(false)
			}
		})()

		let hasConnectedOnce = false
		const es = new EventSource("/api/events")
		es.onopen = () => {
			setSseConnected(true)
			if (hasConnectedOnce && !cancelled) void refreshHistory()
			hasConnectedOnce = true
		}
		es.onerror = () => setSseConnected(false)

		const syncIfVisible = () => {
			if (!cancelled && document.visibilityState === "visible") {
				void refreshHistory()
			}
		}
		document.addEventListener("visibilitychange", syncIfVisible)
		window.addEventListener("focus", syncIfVisible)

		let syncChannel: BroadcastChannel | null = null
		if (typeof BroadcastChannel !== "undefined") {
			syncChannel = new BroadcastChannel("corridor-audit-sync")
			syncChannel.onmessage = () => {
				if (!cancelled) void refreshHistory()
			}
		}
		es.onmessage = (msg) => {
			try {
				const parsed = JSON.parse(msg.data) as {
					queueStats?: QueueStats
					snapshot?: {
						queueStats: QueueStats
						provider: ProviderStatus
						breakpointMode: "risk_only" | "step_tool"
						pendingApprovals?: PendingBreakpointDecision[]
					}
					event?: TrajectoryEvent
				}
				if (parsed.queueStats) setQueueStats(parsed.queueStats)
				if (parsed.snapshot) {
					setProvider(parsed.snapshot.provider)
					setBreakpointMode(parsed.snapshot.breakpointMode)
					setQueueStats(parsed.snapshot.queueStats)
					const pendingList = parsed.snapshot.pendingApprovals || []
					if (pendingList.length > 0) {
						setCasesMap((prev) => {
							const next = { ...prev }
							for (const p of pendingList) {
								const cur = next[p.caseId] || createEmptyCase(p.caseId)
								next[p.caseId] = { ...cur, pending: p }
							}
							return next
						})
					}
					return
				}

				const evt = parsed.event
				if (!evt) return
				if (["case.queued", "agent.queued", "agent.started", "agent.completed", "agent.failed", "subagents.delegated", "tool.started", "tool.completed", "breakpoint.paused", "breakpoint.resolved", "audit.verdict", "error"].includes(evt.kind)) {
					setTerminalEvents((prev) => [...prev, {
						id: evt.id,
						timestamp: evt.timestamp,
						kind: evt.kind,
						text: evt.text || (evt.kind === "audit.verdict" ? String((evt.payload?.verdict as AuditVerdict | undefined)?.status ?? "Verdict recorded") : ""),
						agentName: evt.agentName,
						toolName: evt.toolName,
						caseId: evt.caseId,
					}].slice(-160))
				}
				setCaseOrder((prev) => (prev.includes(evt.caseId) ? prev : [...prev, evt.caseId]))
				setActiveCaseId((prev) => prev ?? evt.caseId)

				if (evt.kind === "ledger.entry" && evt.text) {
					setLedgerEvents((prev) =>
						[{ timestamp: evt.timestamp, caseId: evt.caseId, summary: evt.text!, tone: evt.status || "ok" }, ...prev].slice(0, 80),
					)
				}

				if (evt.kind === "audit.verdict" && evt.payload?.verdict) {
					const newV = evt.payload.verdict as AuditVerdict
					setVerdicts((prev) => {
						const idx = prev.findIndex((x) => x.caseId === newV.caseId)
						if (idx >= 0) {
							const copy = [...prev]
							copy[idx] = newV
							return copy
						}
						return [newV, ...prev]
					})
					void refreshHistory()
				}

				if (evt.kind === "agent.completed" || evt.kind === "agent.failed") {
					void refreshHistory()
				}

				setCasesMap((prev) => {
					const cur = prev[evt.caseId] || createEmptyCase(evt.caseId)
					const updated: CaseStreamEntry = {
						...cur,
						agents: { ...cur.agents },
						events: mergeTrajectoryEvents(cur.events, [evt]),
					}
					const parsedAt = Date.parse(evt.timestamp)
					const eventAt = Number.isFinite(parsedAt) ? parsedAt : Date.now()

					if (evt.kind === "case.queued") {
						updated.startedAt = eventAt
						updated.phase = "Lead planning"
						updated.agents = {}
						updated.expectedRoles = []
						updated.verdict = null
						updated.pending = null
						updated.pauseCheckpoint = null
						updated.terms = null
						updated.fx = null
						updated.wire = null
						updated.anomaly = null
						updated.overlaps = []
					} else if (evt.kind === "phase.changed") {
						if (evt.phase) updated.phase = evt.phase
						const ci = evt.payload?.caseInfo as { title?: string; corridor?: string; expectedRoles?: string[] } | undefined
						if (ci?.title) updated.title = ci.title
						if (ci?.corridor) updated.corridor = ci.corridor
						if (ci?.expectedRoles) updated.expectedRoles = ci.expectedRoles
					} else if (evt.kind === "subagents.delegated") {
						if (evt.phase) updated.phase = evt.phase
						const ci = evt.payload?.caseInfo as { expectedRoles?: string[] } | undefined
						if (ci?.expectedRoles) updated.expectedRoles = ci.expectedRoles
					} else if (evt.kind === "agent.queued" && evt.agentName) {
						const a = { ...(updated.agents[evt.agentName] || createEmptyAgent(evt.agentName)) }
						a.status = "queued"
						updated.agents[evt.agentName] = a
					} else if (evt.kind === "agent.started" && evt.agentName) {
						const a = { ...(updated.agents[evt.agentName] || createEmptyAgent(evt.agentName)) }
						a.status = "running"
						a.startedAt = eventAt
						a.finishedAt = undefined
						a.error = undefined
						a.failureSource = undefined
						a.segments = [...a.segments, { startedAt: eventAt }]
						updated.agents[evt.agentName] = a
					} else if (evt.kind === "agent.thinking" && evt.agentName) {
						const a = { ...(updated.agents[evt.agentName] || createEmptyAgent(evt.agentName)) }
						a.thinking = true
						a.status = "running"
						updated.agents[evt.agentName] = a
					} else if (evt.kind === "agent.reasoning" && evt.agentName) {
						const a = { ...(updated.agents[evt.agentName] || createEmptyAgent(evt.agentName)) }
						a.reasoning += evt.text || ""
						updated.agents[evt.agentName] = a
					} else if (evt.kind === "agent.stream" && evt.agentName) {
						const a = { ...(updated.agents[evt.agentName] || createEmptyAgent(evt.agentName)) }
						a.thinking = false
						a.streamText += evt.text || ""
						updated.agents[evt.agentName] = a
					} else if (evt.kind === "tool.started" && evt.agentName && evt.callId) {
						const a = { ...(updated.agents[evt.agentName] || createEmptyAgent(evt.agentName)) }
						a.tools = {
							...a.tools,
							[evt.callId]: {
								callId: evt.callId,
								toolName: evt.toolName || "tool",
								status: "running",
								durationMs: null,
								argsJson: evt.argsJson,
							},
						}
						updated.agents[evt.agentName] = a
					} else if (evt.kind === "tool.completed" && evt.agentName && evt.callId) {
						const a = { ...(updated.agents[evt.agentName] || createEmptyAgent(evt.agentName)) }
						const prevTool = a.tools[evt.callId] || {
							callId: evt.callId,
							toolName: evt.toolName || "tool",
							status: "ok",
							durationMs: null,
						}
						a.tools = {
							...a.tools,
							[evt.callId]: {
								...prevTool,
								status: evt.status || "ok",
								durationMs: evt.durationMs ?? 1,
								argsJson: evt.argsJson || prevTool.argsJson,
								resultJson: evt.resultJson || "",
							},
						}
						updated.agents[evt.agentName] = a
					} else if (evt.kind === "agent.completed" && evt.agentName) {
						const a = { ...(updated.agents[evt.agentName] || createEmptyAgent(evt.agentName)) }
						a.thinking = false
						a.status = "done"
						a.finishedAt = eventAt
						a.segments = a.segments.map((segment, index) => index === a.segments.length - 1 && segment.endedAt === undefined ? { ...segment, endedAt: eventAt } : segment)
						a.elapsed = `${Math.max(0, (eventAt - a.startedAt) / 1000).toFixed(1)}s`
						a.finalText = evt.text || a.streamText
						updated.agents[evt.agentName] = a
					} else if ((evt.kind === "agent.failed" && evt.agentName) || evt.kind === "error") {
						if (evt.kind === "agent.failed" && evt.agentName) {
							const a = { ...(updated.agents[evt.agentName] || createEmptyAgent(evt.agentName)) }
							a.thinking = false
							a.status = "failed"
							a.finishedAt = eventAt
							a.error = evt.text || "The agent stopped before returning a result."
							a.failureSource = evt.failureSource
							a.elapsed = `${Math.max(0, (eventAt - a.startedAt) / 1000).toFixed(1)}s`
							a.segments = a.segments.map((segment, index) => index === a.segments.length - 1 && segment.endedAt === undefined ? { ...segment, endedAt: eventAt } : segment)
							updated.agents[evt.agentName] = a
						}
						for (const [name, currentAgent] of Object.entries(updated.agents)) {
							if (name === evt.agentName) continue
							if (currentAgent.status === "running" || currentAgent.status === "queued" || currentAgent.status === "paused") {
								updated.agents[name] = {
									...currentAgent,
									thinking: false,
									status: "failed",
									finishedAt: eventAt,
									elapsed: `${Math.max(0, (eventAt - currentAgent.startedAt) / 1000).toFixed(1)}s`,
									error: currentAgent.error || evt.text || "Stopped because the run failed.",
									segments: currentAgent.segments.map((segment, index) => index === currentAgent.segments.length - 1 && segment.endedAt === undefined ? { ...segment, endedAt: eventAt } : segment),
								}
							}
						}
					} else if (evt.kind === "overlap.updated" && evt.payload?.overlaps) {
						updated.overlaps = evt.payload.overlaps as OverlapSignal[]
					} else if (evt.kind === "breakpoint.paused" && evt.payload?.pending) {
						updated.pending = evt.payload.pending as PendingBreakpointDecision
						const a = { ...(updated.agents.AuditorAgent || createEmptyAgent("AuditorAgent")) }
						a.status = "paused"
						a.segments = a.segments.map((segment, index) => index === a.segments.length - 1 && segment.endedAt === undefined ? { ...segment, endedAt: eventAt } : segment)
						updated.agents.AuditorAgent = a
					} else if (evt.kind === "breakpoint.resolved") {
						updated.pending = null
						const a = { ...(updated.agents.AuditorAgent || createEmptyAgent("AuditorAgent")) }
						a.status = "running"
						a.segments = [...a.segments, { startedAt: eventAt }]
						updated.agents.AuditorAgent = a
					} else if (evt.kind === "case.paused") {
						const checkpoint = evt.payload?.checkpoint as CasePauseCheckpoint | undefined
						if (checkpoint) updated.pauseCheckpoint = checkpoint
						for (const [name, currentAgent] of Object.entries(updated.agents)) {
							if (currentAgent.status === "running" || currentAgent.status === "queued") {
								updated.agents[name] = {
									...currentAgent,
									thinking: false,
									status: "paused",
									finishedAt: eventAt,
									elapsed: `${Math.max(0, (eventAt - currentAgent.startedAt) / 1000).toFixed(1)}s`,
									segments: currentAgent.segments.map((segment, index) => index === currentAgent.segments.length - 1 && segment.endedAt === undefined ? { ...segment, endedAt: eventAt } : segment),
								}
							}
						}
					} else if (evt.kind === "case.resumed") {
						updated.pauseCheckpoint = null
					} else if (evt.kind === "audit.verdict" && evt.payload?.verdict) {
						updated.verdict = evt.payload.verdict as AuditVerdict
						updated.pending = null
						updated.pauseCheckpoint = null
					}

					return { ...prev, [evt.caseId]: updated }
				})
			} catch {
				// ignore malformed sse event
			}
		}

		return () => {
			cancelled = true
			document.removeEventListener("visibilitychange", syncIfVisible)
			window.removeEventListener("focus", syncIfVisible)
			syncChannel?.close()
			es.close()
		}
	}, [refreshHistory])

	const resolveBreakpoint = useCallback(
		async (caseId: string, decision: "approve" | "reject" | "stop", reason?: string, approvalId?: string) => {
			const response = await fetch(`/api/breakpoints/${encodeURIComponent(caseId)}/resolve`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ approvalId, decision, reason }),
			})
			if (response.ok) {
				setReviewActionError(null)
				setCasesMap((prev) => {
					const current = prev[caseId]
					return current ? { ...prev, [caseId]: { ...current, pending: null } } : prev
				})
				void refreshHistory()
			} else {
				const payload = await response.json().catch(() => null) as { error?: string } | null
				setReviewActionError(payload?.error || `Review action failed (${response.status}).`)
			}
		},
		[refreshHistory],
	)

	const activeEntry = activeCaseId ? casesMap[activeCaseId] || null : null
	const traceCases = [...caseOrder]
		.reverse()
		.map((caseId) => casesMap[caseId])
		.filter((entry): entry is CaseStreamEntry => Boolean(entry))
	const latestTraceCaseId = traceCases[0]?.caseId ?? activeCaseId
	const traceEntry = (selectedTraceCaseId && casesMap[selectedTraceCaseId] ? casesMap[selectedTraceCaseId] : null)
		?? (latestTraceCaseId ? casesMap[latestTraceCaseId] ?? null : null)
	const modalEntry = modalCaseId ? casesMap[modalCaseId] || null : null
	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				if (modalCaseId) setModalCaseId(null)
				else if (providerModalOpen) setProviderModalOpen(false)
			} else if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && activeEntry?.pending) {
				void resolveBreakpoint(activeEntry.pending.caseId, "approve", undefined, activeEntry.pending.approvalId)
			}
		}
		window.addEventListener("keydown", onKeyDown)
		return () => window.removeEventListener("keydown", onKeyDown)
	}, [modalCaseId, providerModalOpen, activeEntry, resolveBreakpoint])

	const providerBadgeText =
		provider.mode === "unconfigured"
			? `${provider.provider.toUpperCase()} · No Key`
			: `${provider.provider.toUpperCase()} · ${provider.modelName}`

	return (
		<>
			{recoveryOverlayVisible && <WorkspaceRecoveryOverlay stage={recoveryStage} />}
			<div className="workbench-shell flex h-screen flex-col gap-2 overflow-hidden bg-[#080d12] p-2">
			{/* SLIM INSTITUTIONAL TOP BAR */}
			<header className="sticky top-0 z-20 flex h-11 shrink-0 items-center justify-between gap-2 rounded-xl border border-[#1c2a33] bg-[#0d141b] px-3">
				<a
					href="/"
					aria-label="CorridorAudit landing page"
					className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md outline-none transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-[#62e1c3] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d141b]"
				>
					<BrandLogo size={28} />
					<span className="text-base font-extrabold tracking-tight text-[#e3edef]">
						Corridor<span className="text-[#62e1c3]">Audit</span>
					</span>
					<span className="hidden rounded-lg bg-[#101820] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#81949a] xl:inline-block">
						Next.js · Mozaik 6.0
					</span>
					<span
						data-tooltip={`App v${BUILD_PROVENANCE.appVersion} · Source ${BUILD_PROVENANCE.sourceRevision} · ${BUILD_PROVENANCE.workingTree} tree · Audit rules v${BUILD_PROVENANCE.auditRulesVersion}`}
						className="hidden rounded-lg bg-[#0d2725] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#75e4c7] md:inline-block"
					>
						{formatBuildLabel()}
					</span>
				</a>

				<div className="flex min-w-0 items-center gap-2">
					<span className="hidden truncate rounded-lg bg-[#101820] px-2.5 py-1 text-[11.5px] font-medium text-[#a4b4b8] xl:inline-block">
						Live ECB Benchmark · Not Financial Advice
					</span>
					<span className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1c2a33] bg-[#0d141b] px-2.5 py-1 font-mono text-[11.5px] text-[#c7d3d6] tabular 2xl:inline-flex">
						<span className="h-2 w-2 rounded-[3px] bg-emerald-600" />
						Batch: {queueStats.waiting} wait · {queueStats.active} active · {queueStats.done} done
					</span>
				</div>

				{topToast && (
					<div
						role="status"
						className={cn(
							"fixed top-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl border px-4 py-2.5 shadow-2xl backdrop-blur-md",
							topToast.kind === "ok"
								? "border-[#2c4a43] bg-[#0d1f1c]/95 text-[#e3edef]"
								: "border-red-800/80 bg-red-950/95 text-red-100",
						)}
					>
						<span
							className={cn(
								"h-2.5 w-2.5 shrink-0 rounded-full",
								topToast.kind === "ok" ? "animate-pulse bg-[#62e1c3]" : "bg-red-400",
							)}
						/>
						<div className="min-w-0">
							<div className="text-xs font-bold">{topToast.title}</div>
							<div className="text-[11px] text-[#9fb2b8]">{topToast.subtitle}</div>
						</div>
						{topToast.kind === "ok" && (
							<button
								type="button"
					onClick={() => {
					navigateToView("stream")
									setTopToast(null)
								}}
								className="rounded-md border border-[#2c4a43] bg-[#14352d] px-2.5 py-1 text-[11px] font-semibold text-[#62e1c3] hover:bg-[#1a443a]"
							>
								View Live
							</button>
						)}
						<button
							type="button"
							aria-label="Dismiss notification"
							onClick={() => setTopToast(null)}
							className="text-xs text-[#81949a] hover:text-[#e3edef]"
						>
							×
						</button>
					</div>
				)}

				<div className="flex shrink-0 items-center gap-1.5">
					<button
						ref={themeToggleRef}
						type="button"
						aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
						data-tooltip={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
						onClick={toggleTheme}
						className="rounded-md p-1.5 text-[#81949a] transition-colors hover:bg-[#101820] hover:text-[#e3edef]"
					>
						{theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
					</button>
					<button type="button" aria-label="Toggle navigation panel" data-tooltip="Toggle navigation (Ctrl+B)" onClick={() => setLeftCollapsed((v) => !v)} className="hidden rounded p-1.5 text-[#81949a] hover:bg-[#101820] hover:text-[#e3edef] md:inline-flex">
						{leftCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
					</button>
					<button type="button" aria-label="Toggle terminal" data-tooltip="Toggle integrated terminal (Ctrl+J)" onClick={() => setTerminalOpen((v) => !v)} className={cn("rounded p-1.5 hover:bg-[#101820]", terminalOpen ? "text-[#75e4c7]" : "text-[#81949a] hover:text-[#e3edef]")}>
						<TerminalSquare className="h-4 w-4" />
					</button>
					<button type="button" aria-label="Toggle inspection panel" data-tooltip="Toggle inspection panel (Ctrl+Alt+B)" onClick={() => setRightCollapsed((v) => !v)} className="hidden rounded p-1.5 text-[#81949a] hover:bg-[#101820] hover:text-[#e3edef] md:inline-flex">
						{rightCollapsed ? <PanelRightOpen className="h-4 w-4" /> : <PanelRightClose className="h-4 w-4" />}
					</button>
					<SelectBox
						value={breakpointMode}
						onChange={async (val) => {
							const mode = val as "risk_only" | "step_tool"
							setBreakpointMode(mode)
							await fetch("/api/settings/provider", {
								method: "POST",
								headers: { "Content-Type": "application/json" },
								body: JSON.stringify({ breakpointMode: mode }),
							})
						}}
						data-tooltip="Mozaik Interruptible Harness Breakpoint Mode"
						className="w-[142px]"
						buttonClassName="h-8 rounded-lg bg-[#0d141b] text-[11px] sm:text-xs"
						options={[
							{ value: "risk_only", label: "Gate: Auto-Risk" },
							{ value: "step_tool", label: "Gate: Step Every Tool" },
						]}
					/>

					{provider.mode === "live" && (provider.discoveredModels?.length ?? 0) > 0 ? (
						<SelectBox
							value={provider.modelName}
							onChange={async (nextModel) => {
								const res = await fetch("/api/settings/provider", {
									method: "POST",
									headers: { "Content-Type": "application/json" },
									body: JSON.stringify({ provider: provider.provider, modelName: nextModel }),
								})
								const data = (await res.json()) as { provider?: ProviderStatus }
								if (data.provider) setProvider(data.provider)
							}}
							title={`${provider.label} (${provider.modelName})`}
							className="max-w-[260px]"
							buttonClassName="h-8 rounded-lg border-[#225b51] bg-[#0d2725] text-[11.5px] text-[#75e4c7]"
							options={(provider.discoveredModels ?? [provider.modelName]).map((m) => ({
								value: m,
								label: provider.modelAliases?.[m] || formatModelDisplayName(m),
								description: m,
							}))}
						/>
					) : (
						<button
							type="button"
							onClick={() => navigateToView("settings")}
							data-tooltip={`${provider.label} (${provider.modelName})`}
							className={cn(
								"inline-flex h-8 w-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 truncate rounded-lg border px-0 text-[11.5px] font-semibold whitespace-nowrap transition-colors sm:w-auto sm:px-2.5 xl:max-w-[230px] xl:justify-start",
								provider.mode === "unconfigured"
									? "border-[#674b23] bg-[#2c2111] text-[#f0c77f] hover:bg-[#3a2a14]"
									: "border-[#225b51] bg-[#0d2725] text-[#75e4c7] hover:bg-[#12342e]",
							)}
						>
							<span
								className={cn(
									"h-2 w-2 shrink-0 rounded-[3px]",
									provider.mode === "unconfigured" ? "bg-amber-600" : "bg-emerald-600",
								)}
							/>
							<span className="hidden truncate sm:inline xl:hidden">
								{provider.mode === "unconfigured" ? "No Key" : provider.provider.toUpperCase()}
							</span>
							<span className="hidden truncate xl:inline">{providerBadgeText}</span>
						</button>
					)}
					<AuthLogout />
				</div>
			</header>

			{/* 3-PANEL FIXED DESKTOP / LAPTOP WORKSPACE */}
			<div
				className="workbench-grid grid min-h-0 flex-1 gap-2"
				style={{ "--nav-width": leftCollapsed ? "54px" : "244px", "--inspector-width": rightCollapsed ? "48px" : "320px" } as React.CSSProperties}
			>
				{/* LEFT SIDEBAR */}
				<aside className={cn("hidden min-w-0 flex-col overflow-y-auto rounded-xl border border-[#1c2a33] bg-[#0d141b] py-3 md:flex", leftCollapsed ? "items-center px-1.5" : "px-3")}>
					<div className={cn("flex items-center pb-2", leftCollapsed ? "justify-center" : "justify-between px-2")}>
						{!leftCollapsed && <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#71858c]">Workspace</span>}
						{leftCollapsed && <Activity className="h-4 w-4 text-[#71858c]" />}
					</div>
					{/* primary navigation */}
					<div className="sr-only">
						Workspace
					</div>
					<nav className={cn("w-full", leftCollapsed ? "space-y-1" : "space-y-1")} aria-label="Workspace navigation">
						{[
							{ id: "stream" as const, label: "Live Agent Stream", icon: Activity },
							{ id: "inbound" as const, label: "Data Sources", icon: FileUp },
							{ id: "vault" as const, label: "Raw Data Vault", icon: Database },
							{ id: "summary" as const, label: "Corridor Summary", icon: BarChart3 },
						].map((item) => {
							const Icon = item.icon
							const active = view === item.id
							return (
								<button
									key={item.id}
									type="button"
								onClick={() => navigateToView(item.id)}
									className={cn(
										"flex w-full items-center rounded-xl border py-2 text-left text-[12px] transition-colors",
										leftCollapsed ? "justify-center border-transparent px-0" : "gap-2.5 px-2.5",
										active
											? "border-[#225b51] bg-[#0d2725] font-bold text-[#75e4c7]"
											: "border-transparent font-medium text-[#81949a] hover:bg-[#080d12] hover:text-[#e3edef]",
									)}
								>
									<Icon className="h-4 w-4 shrink-0" />
									{!leftCollapsed && <span className="truncate">{item.label}</span>}
								</button>
							)
						})}
					</nav>

					<div className="my-3 h-px w-full bg-[#101820]" />

					{!leftCollapsed && <div className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#71858c]">
						Autonomous Triggers
					</div>}
					<div className={cn("w-full", leftCollapsed ? "space-y-1" : "space-y-1.5")}>
						<input
							ref={quickFileInputRef}
							type="file"
							accept=".csv,.txt,.xml,.json,.pdf,.png,.jpg,.jpeg,.webp"
							className="hidden"
							onChange={(e) => {
								const file = e.target.files?.[0]
								e.target.value = ""
								if (file) void handleQuickUploadFile(file)
							}}
						/>
						<div
							onDragOver={(e) => {
								e.preventDefault()
								setSidebarDragging(true)
							}}
							onDragLeave={() => setSidebarDragging(false)}
							onDrop={(e) => {
								e.preventDefault()
								setSidebarDragging(false)
								const file = e.dataTransfer.files?.[0]
								if (file) void handleQuickUploadFile(file)
							}}
						>
							<Button
								variant="outline"
								className={cn(
									"w-full transition-colors",
									leftCollapsed ? "justify-center px-0" : "justify-start",
									sidebarDragging && "border-[#62e1c3] bg-[#0e2620]/70 text-[#62e1c3]",
								)}
								data-tooltip="Click or drag & drop a file (.csv, .pdf, .txt, .xml, .json)"
								onClick={() => quickFileInputRef.current?.click()}
							>
								<FileUp className="h-3.5 w-3.5" />
								{!leftCollapsed && (sidebarDragging ? "Drop file to ingest..." : "Upload source")}
							</Button>
							{!leftCollapsed && (
								<div className="mt-1.5 px-1">
									{quickUploadStage === "idle" ? (
										<div className="text-[10.5px] text-[#71858c]">
											Click or drag &amp; drop (.csv, .pdf, .txt, .xml, .json)
										</div>
									) : (
										<div className="space-y-1">
											<div
												className={cn(
													"truncate text-[10.5px] font-medium",
													quickUploadStage === "error"
														? "text-red-400"
														: quickUploadStage === "ingested"
															? "text-[#62e1c3]"
															: "text-amber-300",
												)}
											>
												{quickUploadLabel}
											</div>
											<div className="h-1 w-full overflow-hidden rounded-full bg-[#132029]">
												<div
													className={cn(
														"h-full transition-all duration-300",
														quickUploadStage === "uploading" && "w-1/3 animate-pulse bg-amber-400",
														quickUploadStage === "processing" && "w-2/3 animate-pulse bg-amber-400",
														quickUploadStage === "ingested" && "w-full bg-[#62e1c3]",
														quickUploadStage === "error" && "w-full bg-red-500",
													)}
												/>
											</div>
										</div>
									)}
								</div>
							)}
						</div>
					</div>

					<div className={cn("mt-auto w-full border-t border-[#1c2a33] pt-3", leftCollapsed && "flex flex-col items-center")}>
						{!leftCollapsed && <>
						<div className="px-1 pb-2 text-[10.5px] font-bold uppercase tracking-wider text-[#71858c]">
							System Status
						</div>
						<div className="space-y-1.5 px-1 text-xs text-[#a4b4b8]">
							<div className="flex items-center gap-2">
								<span className="h-2 w-2 rounded-full bg-emerald-600" />
								<span>Mozaik @mozaik-ai/core 6.0</span>
							</div>
							<div className="flex items-center gap-2">
								<span className="h-2 w-2 rounded-full bg-emerald-600" />
								<span>ECB Frankfurter API + Cache</span>
							</div>
							<div className="flex items-center gap-2">
								<span
									className={cn(
										"h-2 w-2 rounded-full",
										sseConnected ? "bg-emerald-600" : "bg-amber-600",
									)}
								/>
								<span>{sseConnected ? "SSE Stream Active" : "SSE Reconnecting..."}</span>
							</div>
						</div>
						<Button
							variant={view === "settings" ? "emerald" : "outline"}
							className={cn("mt-3 w-full", view !== "settings" && "bg-[#080d12]")}
							onClick={() => {
								navigateToView("settings", "providers")
							}}
						>
							<Settings className="h-3.5 w-3.5" />
							System Settings
						</Button>
						{localUser && (
							<div className="mt-2 flex items-center gap-1.5">
								<button
									type="button"
									onClick={() => {
										navigateToView("settings", "profile")
									}}
									title="Open User Profile in Settings"
									className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-[#1c2a33] bg-[#080d12] px-2.5 py-2 text-left transition-colors hover:border-[#32454d] hover:bg-[#101820]"
								>
									<div
										style={{ backgroundColor: localUser.avatarColor || "#10b981" }}
										className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[11px] font-black text-white"
									>
										{getInitials(localUser.name)}
									</div>
									<div className="min-w-0 flex-1">
										<div className="truncate text-xs font-semibold text-[#e3edef]">{localUser.name}</div>
										<div className="truncate text-[10.5px] text-[#81949a]">{localUser.email}</div>
									</div>
								</button>
								<form action="/api/auth/logout" method="post">
									<button
										type="submit"
										aria-label="Logout"
										title="Logout"
										className={cn(
											"flex h-[46px] w-10 shrink-0 items-center justify-center rounded-lg border transition-colors",
											theme === "light"
												? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
												: "border-[#1c2a33] bg-[#080d12] text-[#81949a] hover:border-rose-900/60 hover:bg-rose-950/30 hover:text-rose-300",
										)}
									>
										<LogOut className="h-4 w-4" />
									</button>
								</form>
							</div>
						)}
						</>}
						{leftCollapsed && (
							<div className="flex flex-col items-center gap-1.5">
								<button type="button" onClick={() => navigateToView("settings", "providers")} data-tooltip={`System settings: ${provider.label}`} aria-label="Open system settings" className="rounded-md p-2 text-[#81949a] hover:bg-[#101820] hover:text-[#e3edef]"><Settings className="h-4 w-4" /></button>
								{localUser && (
									<>
										<button
											type="button"
											onClick={() => {
											navigateToView("settings", "profile")
											}}
											data-tooltip={`${localUser.name} (${localUser.email})`}
											aria-label="Open user profile in settings"
											style={{ backgroundColor: localUser.avatarColor || "#10b981" }}
											className="flex h-7 w-7 items-center justify-center rounded-md text-[10px] font-black text-white"
										>
											{getInitials(localUser.name)}
										</button>
										<form action="/api/auth/logout" method="post">
											<button
												type="submit"
												data-tooltip="Logout"
												aria-label="Logout"
												className="rounded-md p-1.5 text-[#81949a] hover:bg-rose-950/30 hover:text-rose-400"
											>
												<LogOut className="h-3.5 w-3.5" />
											</button>
										</form>
									</>
								)}
							</div>
						)}
					</div>
				</aside>

				{/* CENTER MAIN PANEL */}
				<main className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[#1c2a33] bg-[#080d12]">
					<div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 md:px-5 lg:px-6">
					<div className="mb-3 flex items-center justify-between gap-2 border-b border-[#1c2a33] pb-2 md:hidden">
						<nav className="flex min-w-0 flex-1 gap-1 overflow-x-auto" aria-label="Mobile workspace navigation">
							{[
								{ id: "stream" as const, label: "Run" },
								{ id: "inbound" as const, label: "Sources" },
								{ id: "vault" as const, label: "Vault" },
								{ id: "summary" as const, label: "Summary" },
								{ id: "settings" as const, label: "Settings" },
							].map((item) => <button key={item.id} type="button" onClick={() => navigateToView(item.id)} className={cn("shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold", view === item.id ? "bg-[#121c24] text-white" : "text-[#81949a] hover:bg-[#101820]")}>{item.label}</button>)}
						</nav>
						<button type="button" aria-label="Open case inspector" onClick={() => { setRightCollapsed(false); setRightDrawerOpen(true) }} className="shrink-0 rounded border border-[#1c2a33] px-2.5 py-1.5 text-xs font-semibold text-[#c7d3d6]">Cases {verdicts.length}</button>
					</div>
					{view === "stream" && (
						<LiveRunConsole
							entry={activeEntry}
							cases={casesMap}
							caseOrder={caseOrder}
							activeCaseId={activeCaseId}
							onSelectCase={setActiveCaseId}
							sseConnected={sseConnected}
							expandedTools={expandedTools}
							onExpandedToolsChange={setExpandedTools}
							onResolveBreakpoint={resolveBreakpoint}
							reviewActionError={reviewActionError}
							onOpenInspector={(caseId: string) => {
								setModalTab("technical")
								setModalCaseId(caseId)
							}}
							onOpenDispute={(caseId: string) => {
								setModalTab("letter")
								setModalCaseId(caseId)
							}}
							onUploadRequest={() => quickFileInputRef.current?.click()}
							onConfigureProvider={() => {
								navigateToView("settings", "providers")
							}}
							onRunCase={(caseId: string) => void handleRunCase(caseId)}
							runPending={runPending}
							runError={runError}
							providerReady={provider.mode === "live"}
							providerLabel={`${provider.label} · ${provider.modelName}`}
							queueStats={queueStats}
							showTrace={false}
							showCaseRail={false}
						/>
					)}
					{view === "inbound" && (
						<InboundSourcesView
							onIngested={() => navigateToView("stream")}
						/>
					)}

					{view === "vault" && (
						<RawVaultView
							onOpenCase={(cid) => {
								setActiveCaseId(cid)
								navigateToView("stream")
							}}
						/>
					)}

					{view === "summary" && (
						<CorridorSummaryView
							verdicts={verdicts}
							casesMap={casesMap}
							provider={provider}
							queueStats={queueStats}
							onSelectCase={(cid) => {
								setModalTab("ledger")
								setModalCaseId(cid)
							}}
						/>
					)}

					{view === "settings" && (
						<SettingsView
							currentProvider={provider}
							breakpointMode={breakpointMode}
							onBreakpointModeChange={setBreakpointMode}
							onProviderSaved={(next) => setProvider(next)}
							initialSection={settingsSection}
							onSectionChange={(section) => navigateToView("settings", section)}
							localUser={localUser}
							onUserUpdated={(updated) => setLocalUser(updated)}
							onDataChanged={async (action, deletedIds) => {
								if (action === "full_reset") {
									setCasesMap({})
									setCaseOrder([])
									setActiveCaseId(null)
									setSelectedTraceCaseId(null)
									setVerdicts([])
									setLedgerEvents([])
									setQueueStats({ waiting: 0, active: 0, done: 0, failed: 0 })
								} else if (deletedIds && deletedIds.length > 0) {
									const removed = new Set(deletedIds)
									setCasesMap((prev) => {
										const next = { ...prev }
										for (const id of removed) delete next[id]
										return next
									})
									setCaseOrder((prev) => prev.filter((id) => !removed.has(id)))
									setActiveCaseId((prev) => (prev && removed.has(prev) ? null : prev))
									setSelectedTraceCaseId((prev) => (prev && removed.has(prev) ? null : prev))
									await refreshHistory()
								} else {
									await refreshHistory()
								}
							}}
							theme={theme}
						/>
					)}
					</div>
					<WorkbenchTerminal
						open={terminalOpen}
						height={terminalHeight}
						events={terminalEvents}
						onHeightChange={setTerminalHeight}
						onClose={() => setTerminalOpen((value) => !value)}
						onGateChange={setBreakpointMode}
						activeTab={bottomTab}
						onTabChange={setBottomTab}
						traceCount={traceEntry?.events.length ?? 0}
						traceContent={
							<RunTracePanel
								entry={traceEntry}
								traceCases={traceCases}
								onTraceCaseChange={setSelectedTraceCaseId}
								expandedTools={expandedTools}
								onExpandedToolsChange={setExpandedTools}
							/>
						}
						queueCount={caseOrder.length}
						queueContent={
							<CaseQueuePanel
								cases={casesMap}
								caseOrder={caseOrder}
								activeCaseId={activeCaseId}
								onSelectCase={(cid) => {
									setActiveCaseId(cid)
									navigateToView("stream")
								}}
								onUploadRequest={() => quickFileInputRef.current?.click()}
								queueStats={queueStats}
							/>
						}
					/>
				</main>

				{/* RIGHT PANEL: 3-TAB ARTIFACTS, CASES & LEDGER */}
				<aside className={cn(
					"workbench-inspector min-w-0 flex-col overflow-hidden rounded-xl border border-[#1c2a33] bg-[#0d141b]",
					rightCollapsed ? "items-center" : "",
					rightDrawerOpen ? "mobile-inspector-open" : "",
				)}>
					{rightCollapsed ? (
						<div className="flex w-full flex-col items-center gap-1 py-2">
							<button type="button" onClick={() => setRightCollapsed(false)} data-tooltip="Expand inspection panel (Ctrl+Alt+B)" aria-label="Expand inspection panel" className="mb-2 rounded p-2 text-[#81949a] hover:bg-[#101820]"><PanelRightOpen className="h-4 w-4" /></button>
							{[
								{ id: "cases" as const, label: "Cases", icon: Activity },
								{ id: "artifacts" as const, label: "Artifacts", icon: Download },
								{ id: "ledger" as const, label: "Ledger", icon: BarChart3 },
							].map((tab) => <button key={tab.id} type="button" data-tooltip={tab.label} aria-label={tab.label} onClick={() => { setRightTab(tab.id); setRightCollapsed(false) }} className={cn("rounded p-2", rightTab === tab.id ? "bg-[#101820] text-[#e3edef]" : "text-[#81949a] hover:bg-[#080d12]")}><tab.icon className="h-4 w-4" /></button>)}
						</div>
					) : <>
					<div className="m-2 flex items-center gap-1">
					<div className="grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-md border border-[#1c2a33] bg-[#101820] p-1">
						{[
								{ id: "cases" as const, label: `Cases ${verdicts.length}` },
							{ id: "artifacts" as const, label: "Artifacts" },
							{ id: "ledger" as const, label: "Ledger" },
						].map((tab) => (
							<button
								key={tab.id}
								type="button"
								onClick={() => setRightTab(tab.id)}
								className={cn(
									"rounded py-1.5 text-[11.5px] font-semibold transition-all",
									rightTab === tab.id
										? "bg-[#0d141b] text-[#e3edef] shadow-sm"
										: "text-[#81949a] hover:text-[#e3edef]",
								)}
							>
								{tab.label}
							</button>
						))}
					</div>
						<button type="button" onClick={() => { setRightCollapsed(true); setRightDrawerOpen(false) }} data-tooltip="Collapse inspection panel (Ctrl+Alt+B)" aria-label="Collapse inspection panel" className="hidden rounded p-1.5 text-[#71858c] hover:bg-[#101820] hover:text-[#c7d3d6] md:inline-flex"><PanelRightClose className="h-4 w-4" /></button>
						<button type="button" onClick={() => setRightDrawerOpen(false)} data-tooltip="Close inspector" aria-label="Close inspector" className="rounded p-1.5 text-[#71858c] hover:bg-[#101820] hover:text-[#c7d3d6] md:hidden"><X className="h-4 w-4" /></button>
					</div>

					<div className="flex-1 space-y-2 overflow-y-auto px-3 pb-4">
						{rightTab === "cases" &&
							(verdicts.length === 0 ? (
								<div className="px-1 py-3 text-xs text-[#81949a]">
									Completed case verdicts and dispute artifacts will appear here.
								</div>
							) : (
								verdicts.map((v) => {
									const ccy = v.numbers.settledCurrency
									const delta =
										v.numbers.recoverableFeeMinor > 0
											? `Potential fee flag: ${fmtClientMoney(v.numbers.recoverableFeeMinor, ccy)} · FX estimate: ${fmtClientMoney(-v.numbers.fxSpreadLossMinor, ccy)}`
											: v.numbers.unexplainedVarianceMinor !== 0
												? `Variance: ${fmtClientMoney(v.numbers.unexplainedVarianceMinor, ccy)}`
												: `Variance: ${fmtClientMoney(0, ccy)} · FX: ${fmtClientMoney(v.numbers.fxSpreadLossMinor, ccy)}`
									return (
										<Card
											key={v.caseId}
											onClick={() => {
								setActiveCaseId(v.caseId)
								navigateToView("stream")
								setRightDrawerOpen(false)
											}}
											className={cn(
												"cursor-pointer p-3 transition-colors hover:border-[#32454d]",
												v.caseId === activeCaseId && "border-amber-400 bg-[#2c2111]/70",
											)}
										>
											<div className="mb-1 flex items-center justify-between gap-2">
												<strong className="truncate font-mono text-xs text-[#e3edef]">
													{v.caseId} · {v.invoiceId}
												</strong>
												<Badge variant={verdictBadgeVariant(v.status)}>
									{verdictStatusLabel(v.status)}
												</Badge>
											</div>
											<div className="font-mono text-[11.5px] text-[#a4b4b8]">{delta}</div>
											<div className="mt-2.5 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
												<Button
													variant="outline"
													size="sm"
													onClick={() => {
														setModalTab("technical")
														setModalCaseId(v.caseId)
													}}
												>
													Full Fields
													<ArrowUpRight className="h-3 w-3" />
												</Button>
												{v.disputeNotice && (
													<Button
														variant="outline"
														size="sm"
														onClick={() => {
															setModalTab("letter")
															setModalCaseId(v.caseId)
														}}
													>
														Review request.txt
													</Button>
												)}
												<a
													href={`/api/report/${encodeURIComponent(v.caseId)}?format=json`}
													download
													className="inline-flex h-7 items-center rounded border border-[#32454d] bg-[#0d141b] px-2.5 text-[11.5px] font-semibold text-[#c7d3d6] hover:bg-[#080d12]"
												>
													JSON
												</a>
											</div>
										</Card>
									)
								})
							))}

						{rightTab === "artifacts" &&
							(verdicts.length === 0 ? (
								<div className="px-1 py-3 text-xs text-[#81949a]">No downloadable artifacts yet.</div>
							) : (
								verdicts.map((v) => (
									<Card key={v.caseId} className="p-3">
										<div className="mb-2 font-mono text-xs font-bold text-[#e3edef]">{v.caseId}</div>
										<div className="flex flex-wrap gap-1.5">
											<Button
												variant="outline"
												size="sm"
												onClick={() => {
													setModalTab("preview")
													setModalCaseId(v.caseId)
												}}
											>
												Preview Files
											</Button>
											<a
												href={`/api/report/${encodeURIComponent(v.caseId)}?format=pdf`}
												download
												className="inline-flex h-7 items-center gap-1 rounded border border-[#2c4a43] bg-[#0e2620] px-2.5 text-[11.5px] font-semibold text-[#62e1c3] hover:bg-[#14352d]"
											>
												<Download className="h-3 w-3" />
												PDF
											</a>
											<a
												href={`/api/report/${encodeURIComponent(v.caseId)}?format=csv`}
												download
												className="inline-flex h-7 items-center gap-1 rounded border border-[#32454d] bg-[#0d141b] px-2.5 text-[11.5px] font-semibold text-[#c7d3d6] hover:bg-[#080d12]"
											>
												<Download className="h-3 w-3" />
												CSV
											</a>
											<a
												href={`/api/report/${encodeURIComponent(v.caseId)}?format=txt`}
												download
												className="inline-flex h-7 items-center gap-1 rounded border border-[#32454d] bg-[#0d141b] px-2.5 text-[11.5px] font-semibold text-[#c7d3d6] hover:bg-[#080d12]"
											>
												<Download className="h-3 w-3" />
												TXT
											</a>
											<a
												href={`/api/report/${encodeURIComponent(v.caseId)}?format=json`}
												download
												className="inline-flex h-7 items-center gap-1 rounded border border-[#32454d] bg-[#0d141b] px-2.5 text-[11.5px] font-semibold text-[#c7d3d6] hover:bg-[#080d12]"
											>
												<Download className="h-3 w-3" />
												JSON
											</a>
										</div>
									</Card>
								))
							))}

						{rightTab === "ledger" &&
							(ledgerEvents.length === 0 ? (
								<div className="px-1 py-3 text-xs text-[#81949a]">
									Ledger events stream here as agents finalize audits.
								</div>
							) : (
								<div className="divide-y divide-[#1c2a33]">
									{ledgerEvents.map((l, idx) => (
										<div key={`${l.timestamp}-${idx}`} className="px-1 py-2 text-xs">
											<div className="font-mono text-[10.5px] text-[#71858c]">
												{l.timestamp.slice(11, 19)} · {l.caseId}
											</div>
											<MarkdownContent markdown={l.summary} className="text-[#c7d3d6]" />
										</div>
									))}
								</div>
							))}
					</div>
					</>}
				</aside>
			</div>
			{rightDrawerOpen && <button type="button" aria-label="Close inspection panel" onClick={() => setRightDrawerOpen(false)} className="mobile-inspector-backdrop fixed inset-0 z-30 bg-[#080d12]/30 md:hidden" />}

			<footer className="flex h-7 shrink-0 items-center justify-between rounded-xl border border-[#1c2a33] bg-[#0d141b] px-3 text-[10px] text-[#81949a]">
				<div className="flex min-w-0 items-center gap-3">
					<span className="flex items-center gap-1.5"><span className={cn("h-1.5 w-1.5 rounded-full", sseConnected ? "bg-emerald-600" : "bg-amber-600")} />{sseConnected ? "Runtime connected" : "Reconnecting"}</span>
					<span className="hidden truncate sm:inline">{provider.label}</span>
					<span className="hidden font-mono md:inline">{activeCaseId ?? "No active case"}</span>
				</div>
				<div className="flex items-center gap-3 font-mono">
					<span className="hidden sm:inline">{queueStats.waiting} waiting · {queueStats.active} active · {queueStats.done} done</span>
					<button type="button" onClick={() => setTerminalOpen((value) => !value)} className="inline-flex items-center gap-1 hover:text-[#e3edef]"><TerminalSquare className="h-3 w-3" />Terminal</button>
				</div>
			</footer>

			<CaseInspectorModal
				entry={modalEntry}
				activeTab={modalTab}
				onTabChange={setModalTab}
				onClose={() => setModalCaseId(null)}
			/>
			</div>
		</>
	)
}
