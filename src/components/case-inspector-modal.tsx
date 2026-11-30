"use client"

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Download, Eye, FileSpreadsheet, FileText, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { MarkdownContent } from "@/components/markdown-content"
import type { AccountingPaymentApplication, SettlementCase } from "@/core/types"
import { type CaseStreamEntry, dataTrustLabel, fmtClientMoney } from "./corridor-types"
import { deriveVerdictBrief } from "./live-run-model"
import { TraceWaterfall } from "./trace-waterfall"

type PreviewFormat = "pdf" | "csv" | "txt" | "json"

const JSON_TOKEN = /"(?:\\.|[^"\\])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[{}\[\]]|[:,]/g

function HighlightedJson({ value }: { value: string }) {
	const pieces: ReactNode[] = []
	let previousEnd = 0
	let bracketDepth = 0
	let match: RegExpExecArray | null
	let index = 0

	while ((match = JSON_TOKEN.exec(value)) !== null) {
		if (match.index > previousEnd) pieces.push(value.slice(previousEnd, match.index))
		const token = match[0]
		let tokenClass = "json-punctuation"
		if (token.startsWith('"')) {
			tokenClass = /^\s*:/.test(value.slice(JSON_TOKEN.lastIndex)) ? "json-key" : "json-string"
		} else if (/^-?\d/.test(token)) {
			tokenClass = "json-number"
		} else if (token === "true" || token === "false") {
			tokenClass = "json-boolean"
		} else if (token === "null") {
			tokenClass = "json-null"
		} else if (/^[{}\[\]]$/.test(token)) {
			if (token === "}" || token === "]") bracketDepth = Math.max(0, bracketDepth - 1)
			tokenClass = `json-bracket-${bracketDepth % 6}`
			if (token === "{" || token === "[") bracketDepth++
		}
		pieces.push(<span className={tokenClass} key={`json-${index++}`}>{token}</span>)
		previousEnd = JSON_TOKEN.lastIndex
	}
	if (previousEnd < value.length) pieces.push(value.slice(previousEnd))
	JSON_TOKEN.lastIndex = 0
	return <>{pieces}</>
}

function parseCsvRows(csvText: string): string[][] {
	const rows: string[][] = []
	let currentRow: string[] = []
	let currentField = ""
	let inQuotes = false
	for (let i = 0; i < csvText.length; i++) {
		const ch = csvText[i]
		if (inQuotes) {
			if (ch === '"' && csvText[i + 1] === '"') {
				currentField += '"'
				i++
			} else if (ch === '"') {
				inQuotes = false
			} else {
				currentField += ch
			}
		} else if (ch === '"') {
			inQuotes = true
		} else if (ch === ",") {
			currentRow.push(currentField)
			currentField = ""
		} else if (ch === "\n") {
			currentRow.push(currentField.replace(/\r$/, ""))
			if (currentRow.some((c) => c.length > 0)) rows.push(currentRow)
			currentRow = []
			currentField = ""
		} else {
			currentField += ch
		}
	}
	if (currentField.length > 0 || currentRow.length > 0) {
		currentRow.push(currentField.replace(/\r$/, ""))
		rows.push(currentRow)
	}
	return rows
}

function formatCsvHeader(header: string): string {
	const words: Record<string, string> = { id: "ID", fx: "FX", ecb: "ECB", iban: "IBAN", bic: "BIC", bps: "BPS", eq: "Equivalent" }
	return header.split("_").map((word) => words[word.toLowerCase()] ?? `${word.charAt(0).toUpperCase()}${word.slice(1)}`).join(" ")
}

function formatCsvCell(header: string, value: string): string {
	if (!value) return "—"
	const numericValue = Number(value)
	if (!Number.isFinite(numericValue) || !/^-?\d+(?:\.\d+)?$/.test(value)) return value
	if (header.endsWith("_bps")) return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(numericValue)} bps`
	if (/(amount|equivalent|_eq$|settled|spread_loss|fees|fee|tax|variance|leak)/.test(header)) {
		return new Intl.NumberFormat("en-US", {
			minimumFractionDigits: value.includes(".") ? 2 : 0,
			maximumFractionDigits: 2,
		}).format(numericValue)
	}
	return value
}

function spreadsheetColumnName(index: number): string {
	let number = index + 1
	let label = ""
	while (number > 0) {
		number -= 1
		label = String.fromCharCode(65 + (number % 26)) + label
		number = Math.floor(number / 26)
	}
	return label
}

interface CaseInspectorModalProps {
	entry: CaseStreamEntry | null
	activeTab: "ledger" | "technical" | "letter" | "preview" | "trace"
	onTabChange: (tab: "ledger" | "technical" | "letter" | "preview" | "trace") => void
	onClose: () => void
}

type InspectorTab = CaseInspectorModalProps["activeTab"]

const INSPECTOR_TABS: { id: InspectorTab; label: string }[] = [
	{ id: "ledger", label: "Summary & Cent Ledger" },
	{ id: "trace", label: "Trace Waterfall (Gantt)" },
	{ id: "preview", label: "In-Built File Preview (.pdf / .csv / .txt / .json)" },
	{ id: "technical", label: "All Technical Fields (JSON)" },
	{ id: "letter", label: "Review Request Draft (.txt)" },
]

export function CaseInspectorModal({
	entry,
	activeTab,
	onTabChange,
	onClose,
}: CaseInspectorModalProps) {
	const [previewFormat, setPreviewFormat] = useState<PreviewFormat>("pdf")
	const [previewText, setPreviewText] = useState<string>("")
	const [previewLoading, setPreviewLoading] = useState<boolean>(false)
	const [previewError, setPreviewError] = useState<string | null>(null)
	const tabTrackRef = useRef<HTMLDivElement>(null)
	const tabButtonRefs = useRef(new Map<InspectorTab, HTMLButtonElement>())
	const [tabIndicator, setTabIndicator] = useState({ left: 0, top: 0, width: 0, height: 0 })
	const caseId = entry?.verdict?.caseId

	useLayoutEffect(() => {
		const track = tabTrackRef.current
		if (!track) return
		const updateIndicator = () => {
			const button = tabButtonRefs.current.get(activeTab)
			if (!button) return
			const trackBounds = track.getBoundingClientRect()
			const buttonBounds = button.getBoundingClientRect()
			setTabIndicator({
				left: buttonBounds.left - trackBounds.left - track.clientLeft,
				top: buttonBounds.top - trackBounds.top - track.clientTop,
				width: buttonBounds.width,
				height: buttonBounds.height,
			})
		}
		updateIndicator()
		const observer = new ResizeObserver(updateIndicator)
		observer.observe(track)
		for (const button of tabButtonRefs.current.values()) observer.observe(button)
		return () => observer.disconnect()
	}, [activeTab])

	useEffect(() => {
		if (activeTab !== "preview" || !caseId || previewFormat === "pdf") return
		let cancelled = false
		setPreviewLoading(true)
		setPreviewError(null)
		fetch(`/api/report/${encodeURIComponent(caseId)}?format=${previewFormat}&preview=1`)
			.then(async (res) => {
				if (!res.ok) throw new Error(`Failed to load ${previewFormat.toUpperCase()} preview (${res.status})`)
				return res.text()
			})
			.then((txt) => {
				if (!cancelled) setPreviewText(txt)
			})
			.catch((err) => {
				if (!cancelled) setPreviewError(err instanceof Error ? err.message : String(err))
			})
			.finally(() => {
				if (!cancelled) setPreviewLoading(false)
			})
		return () => {
			cancelled = true
		}
	}, [activeTab, caseId, previewFormat])

	const previewEffect = useRef(0)
	useEffect(() => {
		if (activeTab !== "preview" || !caseId) return
		const thisRun = ++previewEffect.current
		setPreviewLoading(previewFormat !== "pdf")
		setPreviewError(null)
		if (previewFormat === "pdf") {
			setPreviewText("")
			return
		}
		let cancelled = false
		fetch(`/api/report/${encodeURIComponent(caseId)}?format=${previewFormat}&preview=1`)
			.then(async (res) => {
				if (!res.ok) throw new Error(`Failed to load ${previewFormat.toUpperCase()} preview (${res.status})`)
				return res.text()
			})
			.then((txt) => {
				if (!cancelled && thisRun === previewEffect.current) setPreviewText(txt)
			})
			.catch((err) => {
				if (!cancelled && thisRun === previewEffect.current) setPreviewError(err instanceof Error ? err.message : String(err))
			})
			.finally(() => {
				if (!cancelled && thisRun === previewEffect.current) setPreviewLoading(false)
			})
		return () => {
			cancelled = true
		}
	}, [activeTab, caseId, previewFormat])

	if (!entry) return null
	if (!entry.verdict) {
		const errorText = entry.events.find((e) => e.kind === "error")?.text
		return (
			<div
				className="fixed inset-0 z-50 flex items-center justify-center bg-[#121c24]/40 p-4 backdrop-blur-[1px]"
				onClick={(e) => {
					if (e.target === e.currentTarget) onClose()
				}}
			>
				<div
					role="dialog"
					aria-modal="true"
					className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#32454d] bg-[#0d141b] shadow-2xl"
				>
					<div className="flex items-center justify-between gap-3 border-b border-[#1c2a33] px-5 py-3.5">
						<div className="flex flex-wrap items-center gap-2.5">
							<h2 className="text-base font-extrabold tracking-tight text-[#e3edef]">
								{entry.caseId} · {entry.title || "Case File"}
							</h2>
							<Badge variant={errorText ? "bad" : entry.pending ? "warn" : "neutral"}>
								{errorText ? "Error" : entry.pending ? "Paused at Breakpoint" : "Awaiting Verdict"}
							</Badge>
						</div>
						<Button variant="outline" size="sm" onClick={onClose}>
							<X className="h-3.5 w-3.5" />
							Esc
						</Button>
					</div>
					<div className="space-y-3 overflow-y-auto p-5 text-xs text-[#c7d3d6]">
						<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
							<Card className="p-3">
								<div className="text-[10px] font-bold uppercase tracking-wider text-[#81949a]">Channel</div>
								<div className="mt-1 font-semibold text-[#e3edef]">{entry.channelLabel || "Uploaded Source"}</div>
							</Card>
							<Card className="p-3">
								<div className="text-[10px] font-bold uppercase tracking-wider text-[#81949a]">Corridor</div>
								<div className="mt-1 font-mono font-semibold text-[#e3edef]">{entry.corridor || "Pending"}</div>
							</Card>
							<Card className="p-3">
								<div className="text-[10px] font-bold uppercase tracking-wider text-[#81949a]">Trace Signals</div>
								<div className="mt-1 font-mono font-semibold text-[#62e1c3]">{entry.events.length} events</div>
							</Card>
						</div>
						{errorText && (
							<div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-rose-300">
								{errorText}
							</div>
						)}
						{entry.pending && (
							<div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-amber-300">
								<div className="font-bold">Breakpoint Paused · {entry.pending.riskLabel}</div>
								<div className="mt-1">{entry.pending.question}</div>
							</div>
						)}
						<Card className="p-4 text-[#81949a]">
							Full ledger, technical JSON, PDF/CSV/TXT file previews, and draft dispute letters will populate here once the audit verdict completes. Use the <strong className="text-[#e3edef]">Trace</strong> tab at the bottom to inspect live specialist signals in the meantime.
						</Card>
					</div>
				</div>
			</div>
		)
	}
	const v = entry.verdict
	const ccy = v.numbers.settledCurrency
	const tech = entry.technical as { fx?: { rateRecord?: { ecbRateDate?: string } } } | null
	const rawCase = (entry.technical as { rawCase?: SettlementCase } | null)?.rawCase
	const accountingPayments = rawCase?.accountingPayments ?? []
	const hasIndependentSettlementEvidence = v.status !== "EVIDENCE_INCOMPLETE"
	const ecbDate = tech?.fx?.rateRecord?.ecbRateDate || "reference"
	const feesTotal = v.numbers.liftingAndRepairFeesMinor + v.numbers.platformFeeMinor
	const brief = deriveVerdictBrief(v)

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-[#121c24]/40 p-2 backdrop-blur-[1px]"
			onClick={(e) => {
				if (e.target === e.currentTarget) onClose()
			}}
		>
			<div
				role="dialog"
				aria-modal="true"
				className="flex h-[calc(100vh-1rem)] max-h-[calc(100vh-1rem)] min-h-0 w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-[#32454d] bg-[#0d141b] shadow-2xl"
			>
				<div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#1c2a33] px-5 py-3.5">
					<div className="flex flex-wrap items-center gap-2.5">
						<h2 className="text-base font-extrabold tracking-tight text-[#e3edef]">
							{v.caseId} · Audit Artifact &amp; Full Technical Inspector
						</h2>
						<Badge variant={v.numbers.unexplainedVarianceMinor === 0 ? "ok" : "bad"} className="font-mono">
							Variance: {fmtClientMoney(v.numbers.unexplainedVarianceMinor, ccy)}
						</Badge>
					</div>
					<Button variant="outline" size="sm" onClick={onClose}>
						<X className="h-3.5 w-3.5" />
						Esc
					</Button>
				</div>

				<div className="shrink-0 overflow-x-auto border-b border-[var(--console-line)] bg-[var(--console-panel)] px-5 py-2">
					<div ref={tabTrackRef} role="tablist" aria-label="Audit inspector sections" className="relative flex w-max min-w-full gap-1 rounded-lg border border-[var(--console-line)] bg-[var(--console-inset)] p-1">
						<div
							aria-hidden="true"
							className="pointer-events-none absolute left-0 top-0 z-0 rounded-md border border-[var(--console-accent-line)] bg-[var(--console-accent-soft)] shadow-[0_1px_4px_var(--console-accent-line)] transition-[transform,width,height] duration-300 ease-out"
							style={{ width: tabIndicator.width, height: tabIndicator.height, transform: `translate(${tabIndicator.left}px, ${tabIndicator.top}px)`, opacity: tabIndicator.width ? 1 : 0 }}
						/>
						{INSPECTOR_TABS.map((tab) => (
							<button
								key={tab.id}
								ref={(node) => {
									if (node) tabButtonRefs.current.set(tab.id, node)
									else tabButtonRefs.current.delete(tab.id)
								}}
								type="button"
								role="tab"
								aria-selected={activeTab === tab.id}
								onClick={() => onTabChange(tab.id)}
								className={cn(
									"relative z-10 shrink-0 whitespace-nowrap rounded-md border border-transparent px-3.5 py-2 text-xs font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--console-accent-line)]",
									activeTab === tab.id ? "text-[var(--console-accent)]" : "text-[var(--console-faint)] hover:text-[var(--console-muted)]",
								)}
							>
								{tab.label}
							</button>
						))}
					</div>
				</div>

				<div className="min-h-0 flex-1 overflow-hidden overscroll-contain p-4 sm:p-5">
					{activeTab === "ledger" && (
						<div className="h-full space-y-4 overflow-y-auto pr-1">
							<div className="rounded-lg border border-[#1c2a33] border-l-4 border-l-emerald-600 bg-[#080d12] p-3.5">
								<div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
									<div className="text-[11px] font-bold tracking-wider text-[#75e4c7] uppercase">
										Structured Finding
									</div>
									{v.dataTrust && (
										<Badge variant={v.dataTrust.level === "VERIFIED_OBSERVED" ? "ok" : "warn"}>
											{dataTrustLabel(v.dataTrust.level)}
										</Badge>
									)}
								</div>
								<MarkdownContent markdown={brief.headline} className="text-sm text-[#e3edef]" />
								<div className="mt-2.5 grid grid-cols-1 gap-x-5 gap-y-1.5 border-t border-[#1c2a33] pt-2.5 text-xs sm:grid-cols-2">
									{brief.rows.map((row) => (
										<div key={row.label} className="flex items-baseline justify-between gap-2">
											<span className="text-[#81949a]">{row.label}</span>
											<span className="font-mono text-[11.5px] font-semibold text-[#c7d3d6]">{row.value}</span>
										</div>
									))}
								</div>
								<div className="mt-2.5 border-t border-[#1c2a33] pt-2 text-[11px] text-[#81949a]">
									<span>Checks: <span className="font-mono text-[#c7d3d6]">{brief.checksSummary}</span> · {brief.citationsSummary}</span>
								</div>
							</div>
							{v.dataTrust && (v.dataTrust.missingFields.length > 0 || v.dataTrust.assumptions.length > 0 || v.dataTrust.warnings.length > 0) && (
								<Card className="space-y-1.5 border-amber-500/30 bg-amber-500/5 p-3.5 text-xs">
									<div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
										Data Trust, Missing Fields &amp; Engine Warnings
									</div>
									{v.dataTrust.missingFields.length > 0 && (
										<div className="text-[#c7d3d6]">
											<span className="font-semibold text-[#81949a]">Missing source fields: </span>
											<span className="font-mono text-[11px]">{v.dataTrust.missingFields.join(", ")}</span>
										</div>
									)}
									{v.dataTrust.assumptions.length > 0 && (
										<div className="text-[#a4b4b8]">
											<span className="font-semibold text-[#81949a]">Assumptions used: </span>
											{v.dataTrust.assumptions.join(" · ")}
										</div>
									)}
									{v.dataTrust.warnings.length > 0 && (
										<div className="text-amber-200">
											<span className="font-semibold">Warnings: </span>
											{v.dataTrust.warnings.join(" · ")}
										</div>
									)}
								</Card>
							)}
							{accountingPayments.length > 0 && (
								<Card className="space-y-2.5 p-4">
									<div className="text-[11px] font-bold uppercase tracking-wider text-[#81949a]">
										Accounting Payment Applications
									</div>
									<p className="text-xs text-amber-300">
										These provider ledger entries do not independently confirm bank settlement or bank fees.
									</p>
									<div className="overflow-x-auto">
										<table className="w-full border-collapse text-xs">
											<thead>
												<tr className="border-b border-[#1c2a33] text-left text-[11px] uppercase tracking-wider text-[#81949a]">
													<th className="py-2 pr-3">Provider / Payment</th>
													<th className="py-2 pr-3">Date</th>
													<th className="py-2 pr-3 text-right">Applied amount</th>
													<th className="py-2">Mapping</th>
												</tr>
											</thead>
											<tbody className="divide-y divide-[#1c2a33]">
												{accountingPayments.map((application: AccountingPaymentApplication) => (
													<tr key={application.applicationId}>
														<td className="py-2 pr-3 font-mono">{application.provider} / {application.paymentId}</td>
														<td className="py-2 pr-3">{application.date || "Not supplied"}</td>
														<td className="py-2 pr-3 text-right font-mono">
															{application.amount ? fmtClientMoney(application.amount.amountMinor, application.amount.currency) : "Not allocated"}
														</td>
														<td className="py-2 text-[#a4b4b8]">{application.mappingIssue || application.status || "Mapped"}{application.reconciled === undefined ? "" : application.reconciled ? " · reconciled in provider" : " · unreconciled in provider"}</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
								</Card>
							)}

							<Card className="overflow-hidden">
								<div className="overflow-x-auto">
									<table className="w-full border-collapse text-xs">
										<thead>
											<tr className="border-b border-[#1c2a33] bg-[#080d12] text-[11px] font-bold uppercase tracking-wider text-[#81949a]">
												<th className="px-4 py-2.5 text-left">Reconciliation Line Item</th>
												<th className="px-4 py-2.5 text-right">Amount</th>
											<th className="px-4 py-2.5 text-left">Source Reference</th>
											</tr>
										</thead>
										<tbody className="divide-y divide-[#1c2a33]">
											<tr>
												<td className="px-4 py-2.5 text-[#c7d3d6]">
													Invoice Expected ({v.numbers.invoicedCurrency})
												</td>
												<td className="px-4 py-2.5 text-right font-mono tabular">
													{fmtClientMoney(v.numbers.invoicedMinor, v.numbers.invoicedCurrency)}
												</td>
												<td className="px-4 py-2.5 font-mono text-[#81949a]">[INV:{v.invoiceId}]</td>
											</tr>
											<tr>
												<td className="px-4 py-2.5 text-[#c7d3d6]">ECB Mid-Market Equivalent</td>
												<td className="px-4 py-2.5 text-right font-mono tabular">
													{fmtClientMoney(v.numbers.midMarketEquivalentMinor, ccy)}
												</td>
												<td className="px-4 py-2.5 font-mono text-[#81949a]">[ECB:{ecbDate}]</td>
											</tr>
											<tr>
												<td className="px-4 py-2.5 text-[#c7d3d6]">
													Bank / Platform Hidden FX Spread ({(v.numbers.fxSpreadBps / 100).toFixed(2)}%)
												</td>
												<td className="px-4 py-2.5 text-right font-mono tabular text-amber-700">
													{v.numbers.fxSpreadLossMinor < 0
														? `+${fmtClientMoney(-v.numbers.fxSpreadLossMinor, ccy)}`
														: fmtClientMoney(-v.numbers.fxSpreadLossMinor, ccy)}
												</td>
												<td className="px-4 py-2.5 font-mono text-[#81949a]">
													[FX_SPREAD:{v.numbers.fxSpreadBps}bps]
												</td>
											</tr>
											<tr>
												<td className="px-4 py-2.5 text-[#c7d3d6]">Lifting / Repair / Platform Fees</td>
												<td className="px-4 py-2.5 text-right font-mono tabular text-red-600">
													{fmtClientMoney(-feesTotal, ccy)}
												</td>
												<td className="px-4 py-2.5 font-mono text-[#81949a]">[WIRE:{v.wireId}]</td>
											</tr>
											{v.numbers.withholdingTaxMinor !== 0 && (
												<tr>
													<td className="px-4 py-2.5 text-[#c7d3d6]">Withholding Tax ({ccy})</td>
													<td className="px-4 py-2.5 text-right font-mono tabular text-[#c7d3d6]">
														{fmtClientMoney(-v.numbers.withholdingTaxMinor, ccy)}
													</td>
													<td className="px-4 py-2.5 font-mono text-[#81949a]">[TAX:{v.invoiceId}]</td>
												</tr>
											)}
											<tr className="bg-[#0d2725]/40">
												<td className="px-4 py-2.5 font-semibold text-[#e3edef]">
													{hasIndependentSettlementEvidence ? "Recorded Settlement Amount" : "Independent Settlement Evidence"}
												</td>
												<td className="px-4 py-2.5 text-right font-mono font-bold tabular text-[#75e4c7]">
													{hasIndependentSettlementEvidence ? fmtClientMoney(v.numbers.settledMinor, ccy) : "Not evidenced"}
												</td>
												<td className="px-4 py-2.5 font-mono text-[#81949a]">
													{hasIndependentSettlementEvidence ? "[:32A:/SETTLED]" : "A bank statement or settlement record is required"}
												</td>
											</tr>
											<tr className="bg-[#080d12] font-bold">
												<td className="px-4 py-2.5 text-[#e3edef]">Unexplained Variance</td>
												<td className="px-4 py-2.5 text-right font-mono tabular text-[#e3edef]">
													{fmtClientMoney(v.numbers.unexplainedVarianceMinor, ccy)}
												</td>
												<td className="px-4 py-2.5 font-mono text-[#a4b4b8]">
													{v.sourceRefs.length} SourceRefs
												</td>
											</tr>
										</tbody>
									</table>
								</div>
							</Card>

							<div className="grid gap-4 md:grid-cols-2">
								<Card className="p-4">
									<div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#81949a]">
										Raw Source Proof Excerpts
									</div>
									<pre className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-[#1c2a33] bg-[#080d12] p-3 font-mono text-[11px] text-[#c7d3d6]">
										{v.sourceRefs
											.map((r) => `[${r.sourceType}:${r.recordId}:${r.field}] ${r.rawExcerpt}`)
											.join("\n")}
									</pre>
								</Card>

								<Card className="flex flex-col justify-between p-4">
									<div>
										<div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#81949a]">
											Calculated Reference Comparison &amp; Exports
										</div>
										<p className="mb-3 text-xs text-[#c7d3d6]">
											Submitted settlement:{" "}
											<strong className="font-mono text-[#e3edef]">
												{fmtClientMoney(v.replay.actualNetMinor, ccy)}
											</strong>{" "}
											vs. Calculated ECB mid-market reference:{" "}
											<strong className="font-mono text-[#75e4c7]">
												{fmtClientMoney(v.replay.optimalTransparentNetMinor, ccy)}
											</strong>
										</p>
										<Badge variant="ok" className="mb-4 font-mono">
											Estimated difference: {fmtClientMoney(v.replay.totalLeakMinor, ccy)} (
											{(v.replay.totalLeakBps / 100).toFixed(2)}%)
										</Badge>
									</div>

									<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
										<Button
											variant="outline"
											size="sm"
										className="h-8 w-full gap-1.5 px-2 text-[11px] sm:px-2.5 sm:text-[11.5px]"
											onClick={() => onTabChange("preview")}
										>
											<Eye className="h-3.5 w-3.5" />
											Preview Files
										</Button>
										<a
											href={`/api/report/${encodeURIComponent(v.caseId)}?format=pdf`}
											download
											className="inline-flex h-8 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#2c4a43] bg-[#0e2620] px-2 text-[11px] font-semibold text-[#62e1c3] hover:bg-[#14352d] sm:px-2.5 sm:text-[11.5px]"
										>
											<Download className="h-3.5 w-3.5" />
											Report (.pdf)
										</a>
										<a
											href={`/api/report/${encodeURIComponent(v.caseId)}?format=csv`}
											download
											className="inline-flex h-8 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#32454d] bg-[#0d141b] px-2 text-[11px] font-semibold text-[#c7d3d6] hover:bg-[#080d12] sm:px-2.5 sm:text-[11.5px]"
										>
											<FileSpreadsheet className="h-3.5 w-3.5" />
											Sheet (.csv)
										</a>
										<a
											href={`/api/report/${encodeURIComponent(v.caseId)}?format=txt`}
											download
											className="inline-flex h-8 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#121c24] px-2 text-[11px] font-semibold text-white hover:bg-[#17232b] sm:px-2.5 sm:text-[11.5px]"
										>
											<Download className="h-3.5 w-3.5" />
											Draft (.txt)
										</a>
										<a
											href={`/api/report/${encodeURIComponent(v.caseId)}?format=json`}
											download
											className="inline-flex h-8 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#32454d] bg-[#0d141b] px-2 text-[11px] font-semibold text-[#c7d3d6] hover:bg-[#080d12] sm:px-2.5 sm:text-[11.5px]"
										>
											<FileText className="h-3.5 w-3.5" />
											Full (.json)
										</a>
									</div>
								</Card>
							</div>
						</div>
					)}

					{activeTab === "trace" && (
						<TraceWaterfall entry={entry} />
					)}

					{activeTab === "preview" && (
						<div className="flex h-full min-h-0 flex-col gap-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="flex flex-wrap gap-1.5">
									{(
										[
											{ id: "pdf", label: "PDF Report (.pdf)" },
											{ id: "csv", label: "Spreadsheet (.csv)" },
											{ id: "txt", label: "Text Draft (.txt)" },
											{ id: "json", label: "JSON Payload (.json)" },
										] as const
									).map((fmt) => (
										<button
											key={fmt.id}
											type="button"
											onClick={() => setPreviewFormat(fmt.id)}
											className={cn(
												"rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors",
												previewFormat === fmt.id
													? "border-[#2c4a43] bg-[#0e2620] text-[#62e1c3]"
													: "border-[#1c2a33] bg-[#080d12] text-[#81949a] hover:text-[#e3edef]",
											)}
										>
											{fmt.label}
										</button>
									))}
								</div>
								<a
									href={`/api/report/${encodeURIComponent(v.caseId)}?format=${previewFormat}`}
									download
									className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#2c4a43] bg-[#0e2620] px-3 text-xs font-semibold text-[#62e1c3] hover:bg-[#14352d]"
								>
									<Download className="h-3.5 w-3.5" />
									Download .{previewFormat}
								</a>
							</div>

							{previewFormat === "pdf" ? (
								<div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-[#1c2a33] bg-[#080d12]">
									<iframe
										title={`${v.caseId} PDF Preview`}
										src={`/api/report/${encodeURIComponent(v.caseId)}?format=pdf&preview=1`}
										className="h-full min-h-[320px] w-full bg-white"
									/>
								</div>
							) : previewLoading ? (
								<div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-[#1c2a33] bg-[#080d12] p-6 text-xs text-[#81949a]">
									Loading .{previewFormat} preview...
								</div>
							) : previewError ? (
								<div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-red-900/60 bg-red-950/30 p-4 text-xs text-red-300">
									{previewError}
								</div>
							) : previewFormat === "csv" ? (
								(() => {
									const rows = parseCsvRows(previewText)
									const headers = rows[0] ?? []
									const bodyRows = rows.slice(1)
									const blankRowCount = Math.max(0, 18 - bodyRows.length)
									return (
						<div className="min-h-0 flex-1 overflow-auto rounded-lg border border-[var(--console-line-strong)] bg-[var(--console-panel)]">
							<table className="h-max w-max min-w-full min-w-[1800px] border-separate border-spacing-0 align-top text-[11px]">
								<thead className="sticky top-0 z-10">
									<tr className="bg-[var(--console-inset)] text-center font-mono text-[9px] font-medium text-[var(--console-faint)]">
										<th aria-label="Row number" className="sticky left-0 z-20 w-12 min-w-12 border-b border-r border-[var(--console-line)] bg-[var(--console-inset)] px-2 py-1.5">#</th>
										{headers.map((header, i) => (
											<th key={i} scope="col" className="min-w-[132px] border-b border-r border-[var(--console-line)] px-3 py-1.5 font-medium last:border-r-0">
												{spreadsheetColumnName(i)}
											</th>
										))}
									</tr>
									<tr className="bg-[var(--console-panel-2)] text-left font-bold text-[var(--console-accent)]">
										<th scope="col" className="sticky left-0 z-20 w-12 min-w-12 border-b border-r border-[var(--console-line-strong)] bg-[var(--console-panel-2)] px-2 py-2.5 text-center text-[10px]">#</th>
										{headers.map((header, i) => {
											const numericColumn = /(amount|equivalent|_eq$|settled|spread_loss|fees|fee|tax|variance|leak|_bps$)/.test(header)
											return (
												<th key={i} scope="col" className={cn("min-w-[132px] whitespace-nowrap border-b border-r border-[var(--console-line-strong)] px-3 py-2.5 font-semibold last:border-r-0", numericColumn && "text-right")}>
													{formatCsvHeader(header)}
												</th>
											)
										})}
									</tr>
								</thead>
								<tbody>
									{[...bodyRows, ...Array.from({ length: blankRowCount }, () => [])].map((row, rIdx) => (
										<tr key={rIdx} className={cn("h-9 text-[var(--console-ink)]", rIdx % 2 === 1 ? "bg-[var(--console-panel-2)]" : "bg-[var(--console-panel)]")}>
											<th scope="row" className="sticky left-0 z-[1] w-12 min-w-12 border-b border-r border-[var(--console-line)] bg-[var(--console-inset)] px-2 text-center font-mono text-[10px] font-normal tabular-nums text-[var(--console-faint)]">{rIdx + 1}</th>
											{headers.map((header, cIdx) => {
												const cell = row[cIdx] ?? ""
												const numericColumn = /(amount|equivalent|_eq$|settled|spread_loss|fees|fee|tax|variance|leak|_bps$)/.test(header)
												const summaryColumn = header === "summary"
												return (
													<td key={cIdx} title={cell || undefined} className={cn(
														"h-9 border-b border-r border-[var(--console-line)] px-3 font-mono text-[11px] last:border-r-0",
														numericColumn && "whitespace-nowrap text-right tabular-nums",
														!numericColumn && !summaryColumn && "whitespace-nowrap",
														summaryColumn && "max-w-[420px] whitespace-normal font-sans leading-5",
													)}>
														{cell ? formatCsvCell(header, cell) : <span aria-hidden="true">&nbsp;</span>}
													</td>
												)
											})}
										</tr>
									))}
								</tbody>
							</table>
						</div>
									)
								})()
							) : (
								<pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#1c2a33] bg-[#080d12] p-4 font-mono text-xs text-[#c7d3d6]">
									{previewFormat === "json" ? <HighlightedJson value={previewText} /> : previewText}
								</pre>
							)}
						</div>
					)}

					{activeTab === "technical" && (
						<pre className="h-full min-h-0 w-full overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#1c2a33] bg-[#080d12] p-4 font-mono text-[11.5px] text-[#c7d3d6]">
							<HighlightedJson value={JSON.stringify(entry.technical || v, null, 2)} />
						</pre>
					)}

					{activeTab === "letter" && (
						<div className="flex h-full min-h-0 flex-col gap-3">
							<pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#1c2a33] bg-[#080d12] p-4 font-mono text-xs text-[#c7d3d6]">
								{v.disputeNotice ||
									"No potential OUR fee discrepancy was calculated from the supplied values. This is not an independent bank confirmation or audit certificate."}
							</pre>
							<a
								href={`/api/report/${encodeURIComponent(v.caseId)}?format=txt`}
								download
								className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#121c24] px-3 text-xs font-semibold text-white hover:bg-[#17232b]"
							>
								<Download className="h-3.5 w-3.5" />
								Download .txt
							</a>
						</div>
					)}
				</div>
			</div>
		</div>
	)
}
