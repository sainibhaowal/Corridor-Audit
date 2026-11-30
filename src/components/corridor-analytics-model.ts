import type { AuditStatus, AuditVerdict, DataTrustLevel } from "@/core/types"
import { fmtClientMoney, verdictStatusLabel } from "./corridor-types"

export type TrendMetric = "leakBps" | "fxBps" | "feesMinor" | "settled"
export type TrendMode = "area" | "line" | "bar"
export type BreakdownMode = "bar" | "donut"

export interface TrendPoint {
	caseId: string
	shortLabel: string
	corridor: string
	dateLabel: string
	timeLabel: string
	status: AuditStatus
	statusLabel: string
	trustLevel: DataTrustLevel
	value: number
	formattedValue: string
	invoicedFormatted: string
	settledFormatted: string
	fxFormatted: string
	feesFormatted: string
	recoverableFormatted: string
	varianceFormatted: string
	leakFormatted: string
	citationsCount: number
}

export interface YAxisTick {
	value: number
	ratio: number
	label: string
}

export interface TrendModel {
	metric: TrendMetric
	unitLabel: string
	points: TrendPoint[]
	maxScale: number
	yTicks: YAxisTick[]
	peak: number
	avg: number
	min: number
	latest: number
	peakLabel: string
	avgLabel: string
	latestLabel: string
	avgRatio: number
}

export interface LeakSegment {
	key: "fx" | "lifting" | "platform" | "tax" | "recoverable"
	label: string
	description: string
	minor: number
	pct: number
	color: string
	formatted: string
}

export interface LeakBreakdownModel {
	primaryCcy: string
	total: number
	totalFormatted: string
	caseCount: number
	items: LeakSegment[]
}

export function minorToUnits(minor: number, currency: string): number {
	const exp = currency === "JPY" ? 0 : currency === "KWD" || currency === "BHD" ? 3 : 2
	return minor / Math.pow(10, exp)
}

function formatCompactMoney(units: number, currency: string): string {
	const symbol =
		currency === "EUR"
			? "€"
			: currency === "GBP"
				? "£"
				: currency === "JPY"
					? "¥"
					: currency === "CHF"
						? "CHF "
						: "$"
	if (Math.abs(units) >= 1_000_000) return `${symbol}${(units / 1_000_000).toFixed(1)}M`
	if (Math.abs(units) >= 1_000) return `${symbol}${(units / 1_000).toFixed(1)}k`
	if (Number.isInteger(units)) return `${symbol}${units}`
	return `${symbol}${units.toFixed(2)}`
}

export function formatMetricTick(metric: TrendMetric, value: number, currency: string): string {
	if (metric === "leakBps" || metric === "fxBps") {
		if (value >= 1000) return `${(value / 100).toFixed(1)}%`
		return `${Math.round(value)} bps`
	}
	return formatCompactMoney(value, currency)
}

export function formatMetricSummary(metric: TrendMetric, value: number, currency: string): string {
	if (metric === "leakBps" || metric === "fxBps") {
		return `${(value / 100).toFixed(2)}% (${Math.round(value)} bps)`
	}
	return formatCompactMoney(value, currency)
}

/**
 * Computes rounded fintech scale ceiling & evenly spaced Y-axis ticks
 * with >= 12% headroom above maxValue so points never clip the top border.
 */
export function computeNiceScale(maxValue: number, tickCount = 4): { maxScale: number; ratios: number[]; values: number[] } {
	const safeMax = Math.max(maxValue, 0)
	if (safeMax === 0) {
		const fallbackStep = 25
		const values = Array.from({ length: tickCount + 1 }, (_, i) => i * fallbackStep)
		const maxScale = values[values.length - 1]
		return {
			maxScale,
			values,
			ratios: values.map((v) => v / maxScale),
		}
	}

	const paddedMax = safeMax * 1.14
	const roughStep = paddedMax / tickCount
	const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)))
	const residual = roughStep / magnitude
	const niceFactor = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 2.5 ? 2.5 : residual <= 5 ? 5 : 10
	const step = niceFactor * magnitude
	const maxScale = Math.max(step * tickCount, Math.ceil(paddedMax / step) * step)
	const actualStep = maxScale / tickCount
	const values = Array.from({ length: tickCount + 1 }, (_, i) => i * actualStep)
	return {
		maxScale,
		values,
		ratios: values.map((v) => v / maxScale),
	}
}

export function formatShortCaseLabel(caseId: string): string {
	const trailing = caseId.match(/(\d{3,4})$/)
	if (trailing && caseId.length > 10) {
		const prefix = caseId.split("-")[0]
		return `${prefix}-${trailing[1]}`
	}
	return caseId
}

export function formatCorridorPair(v: AuditVerdict): string {
	const inv = v.numbers.invoicedCurrency || "USD"
	const set = v.numbers.settledCurrency || inv
	return inv === set ? set : `${inv}→${set}`
}

export function buildTrendModel(verdicts: AuditVerdict[], metric: TrendMetric): TrendModel {
	const sorted = [...verdicts].sort((a, b) => a.completedAt.localeCompare(b.completedAt)).slice(-16)
	const primaryCcy = sorted[0]?.numbers.settledCurrency || "USD"

	const points: TrendPoint[] = sorted.map((v) => {
		const ccy = v.numbers.settledCurrency || "USD"
		const invCcy = v.numbers.invoicedCurrency || ccy
		const feesMinor = v.numbers.liftingAndRepairFeesMinor + v.numbers.platformFeeMinor
		const value =
			metric === "leakBps"
				? Math.max(0, v.replay.totalLeakBps)
				: metric === "fxBps"
					? Math.max(0, v.numbers.fxSpreadBps)
					: metric === "feesMinor"
						? Math.max(0, minorToUnits(feesMinor + v.numbers.recoverableFeeMinor, ccy))
						: Math.max(0, minorToUnits(v.numbers.settledMinor, ccy))

		const formattedValue =
			metric === "leakBps" || metric === "fxBps"
				? `${(value / 100).toFixed(2)}% (${Math.round(value)} bps)`
				: metric === "feesMinor"
					? fmtClientMoney(feesMinor + v.numbers.recoverableFeeMinor, ccy)
					: fmtClientMoney(v.numbers.settledMinor, ccy)

		return {
			caseId: v.caseId,
			shortLabel: formatShortCaseLabel(v.caseId),
			corridor: formatCorridorPair(v),
			dateLabel: v.completedAt.slice(5, 10),
			timeLabel: v.completedAt.slice(11, 16) || "00:00",
			status: v.status,
			statusLabel: verdictStatusLabel(v.status),
			trustLevel: v.dataTrust?.level || (v.status === "EVIDENCE_INCOMPLETE" ? "UNVERIFIED_ESTIMATE" : "PARTIAL_WITH_ASSUMPTIONS"),
			value,
			formattedValue,
			invoicedFormatted: fmtClientMoney(v.numbers.invoicedMinor, invCcy),
			settledFormatted: fmtClientMoney(v.numbers.settledMinor, ccy),
			fxFormatted: `${fmtClientMoney(v.numbers.fxSpreadLossMinor, ccy)} (${v.numbers.fxSpreadBps} bps)`,
			feesFormatted: fmtClientMoney(feesMinor, ccy),
			recoverableFormatted: fmtClientMoney(v.numbers.recoverableFeeMinor, ccy),
			varianceFormatted: fmtClientMoney(v.numbers.unexplainedVarianceMinor, ccy),
			leakFormatted: `${fmtClientMoney(v.replay.totalLeakMinor, ccy)} (${v.replay.totalLeakBps} bps)`,
			citationsCount: v.sourceRefs.length,
		}
	})

	const rawValues = points.map((p) => p.value)
	const peak = rawValues.length > 0 ? Math.max(...rawValues) : 0
	const min = rawValues.length > 0 ? Math.min(...rawValues) : 0
	const avg = rawValues.length > 0 ? rawValues.reduce((a, b) => a + b, 0) / rawValues.length : 0
	const latest = rawValues.length > 0 ? rawValues[rawValues.length - 1] : 0

	const scale = computeNiceScale(peak, 4)
	const yTicks: YAxisTick[] = scale.values.map((val, idx) => ({
		value: val,
		ratio: scale.ratios[idx],
		label: formatMetricTick(metric, val, primaryCcy),
	}))

	return {
		metric,
		unitLabel: metric === "leakBps" ? "Total Leak (bps)" : metric === "fxBps" ? "FX Spread (bps)" : metric === "feesMinor" ? `Fees & Recoverable (${primaryCcy})` : `Settled Volume (${primaryCcy})`,
		points,
		maxScale: scale.maxScale,
		yTicks,
		peak,
		avg,
		min,
		latest,
		peakLabel: formatMetricSummary(metric, peak, primaryCcy),
		avgLabel: formatMetricSummary(metric, avg, primaryCcy),
		latestLabel: formatMetricSummary(metric, latest, primaryCcy),
		avgRatio: scale.maxScale > 0 ? Math.min(1, Math.max(0, avg / scale.maxScale)) : 0,
	}
}

/**
 * Generates a smooth monotone SVG cubic Bezier path (`M ... C ...`) in a
 * normalized coordinate system without overshooting flat or zero values.
 */
export function buildSmoothSvgPath(coords: Array<{ x: number; y: number }>, minY = 0, maxY = 100): string {
	if (coords.length === 0) return ""
	if (coords.length === 1) return `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`

	const clampY = (y: number) => Math.max(minY, Math.min(maxY, y))
	const parts = [`M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`]
	for (let i = 0; i < coords.length - 1; i += 1) {
		const p0 = coords[Math.max(0, i - 1)]
		const p1 = coords[i]
		const p2 = coords[i + 1]
		const p3 = coords[Math.min(coords.length - 1, i + 2)]

		const dx = p2.x - p1.x
		const dy1 = (p2.y - p0.y) * 0.16
		const dy2 = (p3.y - p1.y) * 0.16
		const cp1x = p1.x + dx * 0.38
		const cp1y = clampY(p1.y + dy1)
		const cp2x = p2.x - dx * 0.38
		const cp2y = clampY(p2.y - dy2)
		parts.push(
			`C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
		)
	}
	return parts.join(" ")
}

export function buildLeakBreakdownModel(evidenceBacked: AuditVerdict[]): LeakBreakdownModel {
	let fx = 0
	let lifting = 0
	let platform = 0
	let tax = 0
	let recoverable = 0
	const primaryCcy = evidenceBacked[0]?.numbers.settledCurrency || "USD"

	for (const v of evidenceBacked) {
		fx += v.numbers.fxSpreadLossMinor
		lifting += v.numbers.liftingAndRepairFeesMinor
		platform += v.numbers.platformFeeMinor
		tax += v.numbers.withholdingTaxMinor
		recoverable += v.numbers.recoverableFeeMinor
	}

	const rawItems = [
		{
			key: "fx" as const,
			label: "FX Spread",
			description: "Applied bank/platform FX markup vs. ECB mid-market reference rate",
			minor: fx,
			color: "#f59e0b",
		},
		{
			key: "lifting" as const,
			label: "Lifting / Repair",
			description: "Correspondent intermediary deductions (:71G:) & IBAN repair charges",
			minor: lifting,
			color: "#38bdf8",
		},
		{
			key: "platform" as const,
			label: "Platform Fees",
			description: "Processor or marketplace payout fee deducted before bank transfer",
			minor: platform,
			color: "#a78bfa",
		},
		{
			key: "tax" as const,
			label: "Withholding Tax",
			description: "Recorded tax withheld at source from invoice or platform ledger",
			minor: tax,
			color: "#64748b",
		},
		{
			key: "recoverable" as const,
			label: "Recoverable OUR",
			description: "Contract/MT103 :71A:OUR clause violation potentially reclaimable",
			minor: recoverable,
			color: "#14b8a6",
		},
	]

	const total = rawItems.reduce((acc, item) => acc + item.minor, 0)
	return {
		primaryCcy,
		total,
		totalFormatted: fmtClientMoney(total, primaryCcy),
		caseCount: evidenceBacked.length,
		items: rawItems.map((item) => ({
			...item,
			pct: total > 0 ? Math.round((item.minor / total) * 100) : 0,
			formatted: fmtClientMoney(item.minor, primaryCcy),
		})),
	}
}
