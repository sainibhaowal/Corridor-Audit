import { z } from "zod"
import type { AccountingPaymentApplication, InvoiceInput, SettlementCase, WireOrBankInput } from "../types"
import { IngestionLimitError, MAX_CASES_PER_INGESTION, MAX_CANDIDATE_WIRES_PER_CASE } from "./limits"

const opt = <T extends z.ZodTypeAny>(schema: T) =>
	schema.nullish().transform((value) => (value === null ? undefined : value))

const optNonEmpty = (maxLen: number) =>
	z.string().max(maxLen).nullish().transform((value) => {
		const trimmed = value?.trim()
		return trimmed ? trimmed : undefined
	})

const optUrl = z.union([z.string().url(), z.literal("")]).nullish().transform((value) => {
	const trimmed = value?.trim()
	return trimmed ? trimmed : undefined
})

const currency = z.string().regex(/^[A-Za-z]{3}$/, "Currency must be a three-letter ISO code.").transform((value) => value.toUpperCase())
const money = z.object({
	amountMinor: z.number().int().safe(),
	currency,
}).passthrough()

const sourceRef = z.object({
	sourceType: z.enum(["invoice", "mt103", "camt053", "bank_csv", "platform_csv", "pdf_extract", "workspace_policy", "ecb_fx", "evidence_gap"]),
	recordId: z.string().min(1).max(500),
	field: z.string().min(1).max(500),
	rawExcerpt: z.string().max(20_000),
	url: optUrl,
}).passthrough()

const accountingPayment = z.object({
	provider: z.enum(["quickbooks", "xero"]),
	applicationId: z.string().min(1).max(500),
	paymentId: z.string().min(1).max(500),
	invoiceRecordId: z.string().min(1).max(500),
	date: z.iso.date().optional(),
	amount: money.optional(),
	status: z.string().max(100).optional(),
	reconciled: z.boolean().optional(),
	mappingIssue: z.string().max(1000).optional(),
	sourceRef,
}).passthrough()

const invoice = z.object({
	invoiceId: z.string().trim().min(1).max(500),
	vendorOrClient: optNonEmpty(500),
	vendorIban: optNonEmpty(100),
	vendorBic: optNonEmpty(50),
	issueDate: opt(z.iso.date()),
	dueDate: opt(z.iso.date()),
	expectedAmount: money,
	expectedSettlementCurrency: opt(currency),
	contractedChargeBearer: opt(z.enum(["OUR", "SHA", "BEN"])),
	withholdingTaxRateBps: opt(z.number().int().min(0).max(10_000)),
	taxMinor: opt(z.number().int().safe()),
	discountMinor: opt(z.number().int().safe()),
	lineItems: opt(z.array(z.object({
		description: z.string().max(1000),
		quantity: z.number().finite(),
		unitPriceMinor: z.number().int().safe(),
		lineTotalMinor: z.number().int().safe(),
	}).passthrough()).max(500)),
	remittanceHint: opt(z.string().max(2000)),
	priorAccountRef: optNonEmpty(500),
	sourceRefs: opt(z.array(sourceRef).max(1000)),
}).passthrough()

const wire = z.object({
	wireId: z.string().trim().min(1).max(500),
	transactionRef: optNonEmpty(500),
	format: opt(z.enum(["mt103", "bank_csv", "camt053", "platform_payout"])),
	platformName: opt(z.enum(["upwork", "stripe", "wise", "paypal", "payoneer", "direct_bank"])),
	rawText: opt(z.string().max(500_000)),
	valueDate: opt(z.iso.date()),
	instructedAmount: opt(money),
	settledAmount: money,
	bankAppliedRate: opt(z.number().finite().positive()),
	chargeBearer: opt(z.enum(["OUR", "SHA", "BEN"])),
	platformFee: opt(money),
	senderCharges: opt(z.array(money).max(1000)),
	receiverCharges: opt(z.array(money).max(1000)),
	repairFee: opt(money),
	remittanceInfo: opt(z.string().max(5000)),
	senderName: optNonEmpty(500),
	beneficiaryName: optNonEmpty(500),
	beneficiaryAccountRef: optNonEmpty(500),
	offHours: opt(z.boolean()),
	watchlistTag: optNonEmpty(500),
	sourceRefs: opt(z.array(sourceRef).max(1000)),
}).passthrough()

const caseSchema = z.object({
	caseId: z.string().trim().min(1).max(500),
	title: opt(z.string().trim().min(1).max(1000)),
	channelLabel: opt(z.string().trim().min(1).max(500)),
	settlementEvidence: opt(z.enum(["observed", "estimated", "incomplete"])),
	evidenceGap: opt(z.string().max(2000)),
	accountingPayments: opt(z.array(accountingPayment).max(1000)),
	invoice: opt(invoice),
	wire,
	candidateWires: opt(z.array(wire).max(MAX_CANDIDATE_WIRES_PER_CASE, {
		message: `A case can contain no more than ${MAX_CANDIDATE_WIRES_PER_CASE} candidate wires.`,
	})),
	createdAt: opt(z.string().min(4).max(100)),
}).passthrough()

export function parseJsonSettlementCases(value: unknown): SettlementCase[] {
	const rows = Array.isArray(value) ? value : [value]
	if (rows.length > MAX_CASES_PER_INGESTION) {
		throw new IngestionLimitError(`An import can contain no more than ${MAX_CASES_PER_INGESTION} settlement cases.`)
	}
	const parsed = z.array(caseSchema).safeParse(rows)
	if (!parsed.success) {
		const firstIssue = parsed.error.issues[0]
		const location = firstIssue?.path.length ? firstIssue.path.join(".") : "payload"
		throw new Error(`Invalid settlement JSON at ${location}: ${firstIssue?.message || "schema validation failed"}`)
	}
	const today = new Date().toISOString().slice(0, 10)
	return parsed.data.map((row): SettlementCase => {
		const missingFields: string[] = []
		const assumptions: string[] = []
		const missingChargeFields = !Array.isArray(row.wire.senderCharges) || !Array.isArray(row.wire.receiverCharges)
		if (missingChargeFields) missingFields.push("wire.senderCharges/receiverCharges")
		if (!row.wire.valueDate) {
			missingFields.push("wire.valueDate")
			assumptions.push(`Used ${row.invoice?.dueDate ?? today} as fallback value date because wire.valueDate was omitted.`)
		}
		if (!row.wire.format) {
			missingFields.push("wire.format")
			assumptions.push("Assumed bank_csv format because wire.format was omitted.")
		}

		let normalizedInvoice: InvoiceInput | undefined
		if (row.invoice) {
			const inv = row.invoice
			if (!inv.vendorOrClient) missingFields.push("invoice.vendorOrClient")
			if (!inv.issueDate) missingFields.push("invoice.issueDate")
			if (!inv.dueDate) missingFields.push("invoice.dueDate")
			if (!inv.expectedSettlementCurrency) missingFields.push("invoice.expectedSettlementCurrency")
			if (!inv.contractedChargeBearer) {
				missingFields.push("invoice.contractedChargeBearer")
				assumptions.push("Contracted charge bearer was not supplied; fee-bearer liability could not be enforced from contract terms.")
			}
			const fallbackDate = inv.dueDate || inv.issueDate || row.wire.valueDate || today
			normalizedInvoice = {
				...inv,
				vendorOrClient: inv.vendorOrClient || "Unknown vendor",
				issueDate: inv.issueDate || fallbackDate,
				dueDate: inv.dueDate || inv.issueDate || fallbackDate,
				expectedSettlementCurrency: inv.expectedSettlementCurrency || inv.expectedAmount.currency,
				contractedChargeBearer: inv.contractedChargeBearer || row.wire.chargeBearer || "SHA",
			} as InvoiceInput
		}

		const criticalContractMissing = Boolean(row.invoice && !row.invoice.contractedChargeBearer) || !row.wire.valueDate
		const evidenceGap = row.evidenceGap || (missingChargeFields
			? "The source does not provide both sender and receiver charge fields, so a complete fee reconciliation is not possible."
			: criticalContractMissing
				? `Source data is missing required audit fields (${missingFields.join(", ")}); conclusions carry documented assumptions.`
				: undefined)
		const settlementEvidence = row.settlementEvidence === "estimated" || row.settlementEvidence === "incomplete"
			? row.settlementEvidence
			: missingChargeFields || criticalContractMissing ? "incomplete" : "observed"

		const resolvedValueDate = row.wire.valueDate || normalizedInvoice?.dueDate || today
		const createdAt = row.createdAt && Number.isFinite(Date.parse(row.createdAt))
			? new Date(Date.parse(row.createdAt)).toISOString()
			: new Date().toISOString()

		return {
			...row,
			title: row.title || `Settlement case ${row.caseId}`,
			channelLabel: row.channelLabel || "JSON settlement import",
			settlementEvidence,
			evidenceGap,
			missingFields: missingFields.length > 0 ? missingFields : undefined,
			assumptions: assumptions.length > 0 ? assumptions : undefined,
			accountingPayments: row.accountingPayments as AccountingPaymentApplication[] | undefined,
			createdAt,
			invoice: normalizedInvoice,
			wire: {
				...row.wire,
				format: row.wire.format || "bank_csv",
				valueDate: resolvedValueDate,
				senderCharges: row.wire.senderCharges || [],
				receiverCharges: row.wire.receiverCharges || [],
			} as WireOrBankInput,
			candidateWires: row.candidateWires?.map((candidate) => ({
				...candidate,
				format: candidate.format || "bank_csv",
				valueDate: candidate.valueDate || resolvedValueDate,
				senderCharges: candidate.senderCharges || [],
				receiverCharges: candidate.receiverCharges || [],
			})) as WireOrBankInput[] | undefined,
		}
	})
}
