"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { Activity, ChevronDown, ChevronUp, CircleHelp, Layers, TerminalSquare, Trash2, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { MarkdownContent } from "@/components/markdown-content"

export interface RuntimeConsoleEvent {
	id: string
	timestamp: string
	kind: string
	text: string
	agentName?: string
	toolName?: string
	caseId: string
}

type ConsoleLine = {
	id: string
	tone: "input" | "output" | "runtime" | "error"
	text: string
	time: string
	caseId?: string
	agentName?: string
	toolName?: string
	eventKind?: string
}

interface WorkbenchTerminalProps {
	open: boolean
	height: number
	events: RuntimeConsoleEvent[]
	onHeightChange: (height: number) => void
	onClose: () => void
	onGateChange: (mode: "risk_only" | "step_tool") => void
	activeTab?: "terminal" | "trace" | "queue"
	onTabChange?: (tab: "terminal" | "trace" | "queue") => void
	traceCount?: number
	traceContent?: ReactNode
	queueCount?: number
	queueContent?: ReactNode
}

function stamp(date = new Date()): string {
	return date.toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

export function WorkbenchTerminal({
	open,
	height,
	events,
	onHeightChange,
	onClose,
	onGateChange,
	activeTab = "terminal",
	onTabChange,
	traceCount = 0,
	traceContent,
	queueCount = 0,
	queueContent,
}: WorkbenchTerminalProps) {
	const [lines, setLines] = useState<ConsoleLine[]>([
		{ id: "welcome", tone: "output", text: "CorridorAudit application console. Type `help` for runtime commands.", time: "--:--:--" },
	])
	const [command, setCommand] = useState("")
	const [history, setHistory] = useState<string[]>([])
	const [historyIndex, setHistoryIndex] = useState(-1)
	const [busy, setBusy] = useState(false)
	const [isDragging, setIsDragging] = useState(false)
	const inputRef = useRef<HTMLInputElement>(null)
	const scrollRef = useRef<HTMLDivElement>(null)
	const seenEvents = useRef(new Set<string>())

	const append = useCallback((tone: ConsoleLine["tone"], text: string) => {
		setLines((previous) => [...previous, { id: `${Date.now()}-${Math.random()}`, tone, text, time: stamp() }].slice(-250))
	}, [])

	useEffect(() => {
		const unseen = events.filter((event) => !seenEvents.current.has(event.id))
		if (unseen.length === 0) return
		for (const event of unseen) seenEvents.current.add(event.id)
		setLines((previous) => [
			...previous,
			...unseen.map((event) => ({
				id: event.id,
				tone: "runtime" as const,
				time: stamp(new Date(event.timestamp)),
				text: event.text || "",
				caseId: event.caseId,
				agentName: event.agentName,
				toolName: event.toolName,
				eventKind: event.kind.replaceAll(".", " "),
			})),
		].slice(-250))
	}, [events])

	useEffect(() => {
		if (open && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
	}, [open, lines])

	const submit = async (raw: string) => {
		const value = raw.trim()
		if (!value || busy) return
		if (value.toLowerCase() === "clear") {
			setLines([])
			setCommand("")
			setHistory((items) => [value, ...items].slice(0, 60))
			setHistoryIndex(-1)
			return
		}
		append("input", `$ ${value}`)
		setHistory((items) => [value, ...items].slice(0, 60))
		setHistoryIndex(-1)
		setCommand("")
		setBusy(true)
		try {
			const response = await fetch("/api/terminal", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ command: value }),
			})
			const result = (await response.json()) as { ok?: boolean; output?: string[]; breakpointMode?: "risk_only" | "step_tool" }
			if (result.breakpointMode) onGateChange(result.breakpointMode)
			for (const line of result.output ?? []) append(response.ok ? "output" : "error", line)
		} catch (error) {
			append("error", error instanceof Error ? error.message : "Console request failed.")
		} finally {
			setBusy(false)
			inputRef.current?.focus()
		}
	}

	return (
		<section
			aria-label="Integrated application terminal"
			className={cn("relative flex shrink-0 flex-col rounded-xl border border-[#32454d] bg-[#11151b] text-[#c7d3d6] overflow-hidden", !open && "h-9")}
			style={{
				...(open ? { height } : {}),
				transition: isDragging ? "none" : "height 220ms cubic-bezier(0.4, 0, 0.2, 1), opacity 180ms ease",
			}}
		>
			{open && (
				<div
					role="separator"
					aria-orientation="horizontal"
					aria-label="Resize panel"
					title="Drag to resize"
					className="group absolute inset-x-0 top-0 z-20 flex h-2.5 cursor-row-resize touch-none select-none items-center justify-center hover:bg-emerald-500/15"
					onPointerDown={(event) => {
						event.preventDefault()
						const startY = event.clientY
						const startHeight = height
						const maxH = Math.max(360, Math.round(window.innerHeight * 0.78))
						setIsDragging(true)
						document.body.style.userSelect = "none"
						document.body.style.cursor = "row-resize"
						let rafId = 0
						let pendingHeight = startHeight
						const flush = () => {
							rafId = 0
							onHeightChange(pendingHeight)
						}
						const move = (moveEvent: PointerEvent) => {
							pendingHeight = Math.max(120, Math.min(maxH, Math.round(startHeight + startY - moveEvent.clientY)))
							if (!rafId) rafId = window.requestAnimationFrame(flush)
						}
						const stop = () => {
							if (rafId) {
								window.cancelAnimationFrame(rafId)
								onHeightChange(pendingHeight)
							}
							setIsDragging(false)
							document.body.style.userSelect = ""
							document.body.style.cursor = ""
							window.removeEventListener("pointermove", move)
							window.removeEventListener("pointerup", stop)
							window.removeEventListener("pointercancel", stop)
						}
						window.addEventListener("pointermove", move)
						window.addEventListener("pointerup", stop)
						window.addEventListener("pointercancel", stop)
					}}
				>
					<span className="h-0.5 w-10 rounded-full bg-[#32454d] transition-colors group-hover:bg-emerald-500" />
				</div>
			)}
			<header className="flex h-9 shrink-0 items-center justify-between border-b border-[#1c2a33] px-3">
				<div className="flex h-full items-center gap-2 text-[11px] font-semibold uppercase tracking-wide">
					<button
						type="button"
						onClick={() => {
							if (!open) onClose()
							onTabChange?.("terminal")
							setTimeout(() => inputRef.current?.focus(), 0)
						}}
						className={cn(
							"inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition-colors",
							activeTab === "terminal"
								? "bg-[#0d2725] text-[#75e4c7]"
								: "text-[#81949a] hover:bg-[#101820] hover:text-[#e3edef]",
						)}
					>
						<TerminalSquare className="h-3 w-3" />
						Terminal
					</button>
					<button
						type="button"
						onClick={() => {
							if (!open) onClose()
							onTabChange?.("trace")
						}}
						className={cn(
							"inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition-colors",
							activeTab === "trace"
								? "bg-[#0d2725] text-[#75e4c7]"
								: "text-[#81949a] hover:bg-[#101820] hover:text-[#e3edef]",
						)}
					>
						<Activity className="h-3 w-3" />
						Trace
						{traceCount > 0 && (
							<span className="rounded-full bg-[#12222c] px-1.5 py-0 font-mono text-[9px] text-[#62e1c3]">
								{traceCount}
							</span>
						)}
					</button>
					<button
						type="button"
						onClick={() => {
							if (!open) onClose()
							onTabChange?.("queue")
						}}
						className={cn(
							"inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition-colors",
							activeTab === "queue"
								? "bg-[#0d2725] text-[#75e4c7]"
								: "text-[#81949a] hover:bg-[#101820] hover:text-[#e3edef]",
						)}
					>
						<Layers className="h-3 w-3" />
						Queue
						{queueCount > 0 && (
							<span className="rounded-full bg-[#12222c] px-1.5 py-0 font-mono text-[9px] text-[#62e1c3]">
								{queueCount}
							</span>
						)}
					</button>
					<span className="ml-2 hidden text-[#81949a] sm:inline">
						{activeTab === "trace"
							? "Run trace · live agent signals"
							: activeTab === "queue"
								? "Case queue · ingested & active runs"
								: "Terminal · app commands"}
					</span>
				</div>
				<div className="flex items-center gap-1">
					{activeTab === "terminal" && (
						<>
							<button type="button" aria-label="Show terminal commands" data-tooltip="Show command help" onClick={() => void submit("help")} className="rounded-lg p-1.5 text-[#71858c] hover:bg-[#0d141b]/10 hover:text-white"><CircleHelp className="h-3.5 w-3.5" /></button>
							<button type="button" aria-label="Clear terminal" data-tooltip="Clear terminal" onClick={() => { setLines([]); inputRef.current?.focus() }} className="rounded-lg p-1.5 text-[#71858c] hover:bg-[#0d141b]/10 hover:text-white"><Trash2 className="h-3.5 w-3.5" /></button>
						</>
					)}
					<button type="button" aria-label={open ? "Collapse panel" : "Expand panel"} data-tooltip={open ? "Collapse panel" : "Expand panel"} onClick={onClose} className="rounded-lg p-1.5 text-[#71858c] hover:bg-[#0d141b]/10 hover:text-white transition-transform duration-300">{open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}</button>
					{open && <button type="button" aria-label="Hide panel" data-tooltip="Hide panel" onClick={onClose} className="rounded-lg p-1.5 text-[#71858c] hover:bg-[#0d141b]/10 hover:text-white"><X className="h-3.5 w-3.5" /></button>}
				</div>
			</header>
			{open && activeTab === "trace" && (
				<div className="min-h-0 flex-1 overflow-hidden p-2">
					{traceContent}
				</div>
			)}
			{open && activeTab === "queue" && (
				<div className="min-h-0 flex-1 overflow-y-auto">
					{queueContent}
				</div>
			)}
			{open && activeTab === "terminal" && (
				<>
				<div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-5" onClick={() => inputRef.current?.focus()}>
					{lines.map((line) => (
						<div key={line.id} className={cn("grid grid-cols-[58px_minmax(0,1fr)] gap-2", line.tone === "input" ? "text-emerald-300" : line.tone === "error" ? "text-rose-300" : line.tone === "runtime" ? "text-sky-200" : "text-[#bccacd]")}>
							<span className={cn("select-none pt-0.5", line.tone === "runtime" ? "text-[#6f9fb5]" : "text-[#82949b]")}>{line.time}</span>
							{line.tone === "runtime" ? (
								<div className="min-w-0 font-sans text-[12px] leading-5">
									<div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
										{line.caseId && <span className="font-mono text-[11px] font-semibold text-[#69d7ba]">{line.caseId}</span>}
										{line.agentName && <span className="font-medium text-[#76bce8]">{line.agentName}</span>}
										{line.toolName && <span className="font-mono text-[11px] text-[#b99af2]">{line.toolName}</span>}
										{line.eventKind && <span className="text-[#d1a866]">{line.eventKind}</span>}
									</div>
										{line.text && <MarkdownContent markdown={line.text} variant="terminal" className="mt-0.5 min-w-0 text-[12px] leading-5 text-[#c7d3d6]" />}
								</div>
							) : (
								<span className="whitespace-pre-wrap break-words">{line.text}</span>
							)}
						</div>
					))}
						{busy && <div className="text-amber-300">Processing app command…</div>}
					</div>
					<form className="flex h-9 shrink-0 items-center gap-2 border-t border-[#1c2a33] px-3 font-mono text-[11px]" onSubmit={(event) => { event.preventDefault(); void submit(command) }}>
						<span className="select-none text-emerald-400">corridoraudit›</span>
						<input
							ref={inputRef}
							value={command}
							onChange={(event) => setCommand(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "ArrowUp" && history.length) { event.preventDefault(); const i = Math.min(historyIndex + 1, history.length - 1); setHistoryIndex(i); setCommand(history[i]) }
								if (event.key === "ArrowDown" && historyIndex >= 0) { event.preventDefault(); const i = historyIndex - 1; setHistoryIndex(i); setCommand(i >= 0 ? history[i] : "") }
							}}
							placeholder="help · status · cases · inspect <caseId> · run <caseId> · health"
							aria-label="Enter an application console command"
							className="min-w-0 flex-1 bg-transparent text-[#bccacd] outline-none placeholder:text-[#a4b4b8]"
						/>
						<span className="hidden text-[#a4b4b8] md:inline">Enter to run · ↑↓ history</span>
					</form>
				</>
			)}
		</section>
	)
}
