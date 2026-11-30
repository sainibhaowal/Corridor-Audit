import type {
	AnomalyAssessment,
	FxAssessment,
	SettlementCase,
	TermsAssessment,
	WireAssessment,
} from "../../core/types"

export function addUniqueNote(target: string[] | undefined, note: string): string[] {
	const next = target ? [...target] : []
	const trimmed = note.trim()
	if (trimmed && !next.includes(trimmed)) next.push(trimmed)
	return next
}

export function mergeUniqueNotes(...lists: Array<string[] | undefined>): string[] {
	const seen = new Set<string>()
	const out: string[] = []
	for (const list of lists) {
		if (!list) continue
		for (const raw of list) {
			const trimmed = raw.trim()
			if (trimmed && !seen.has(trimmed)) {
				seen.add(trimmed)
				out.push(trimmed)
			}
		}
	}
	return out
}

export function synthesizeFallbackTerms(params: {
	caseRecord: SettlementCase
	taxRateBps: number
	taxSource: "invoice" | "workspace_profile"
	taxCountry: string
	taxPolicyVersionId: string
}): TermsAssessment {
	const { caseRecord: c, taxRateBps, taxSource, taxCountry, taxPolicyVersionId } = params
	const inv = c.invoice
	const missingFields: string[] = []
	const assumptions: string[] = []
	if (!inv) {
		missingFields.push("invoice.contractRecord")
		assumptions.push("No invoice or contract was supplied; charge-bearer compliance could not be verified.")
	} else if (c.missingFields?.includes("invoice.contractedChargeBearer")) {
		missingFields.push("invoice.contractedChargeBearer")
		assumptions.push("Contracted charge bearer was missing from source invoice; assumed SHA without asserting a breach.")
	}
	if (taxSource === "workspace_profile") {
		assumptions.push(`Used workspace tax profile ${taxPolicyVersionId} (${taxCountry}, ${taxRateBps} bps) because invoice omitted withholding tax.`)
	}
	return {
		caseId: c.caseId,
		invoiceId: inv?.invoiceId ?? `UNLINKED-${c.caseId}`,
		expectedGrossMinor: inv?.expectedAmount.amountMinor ?? c.wire.instructedAmount?.amountMinor ?? 0,
		expectedCurrency: inv?.expectedAmount.currency ?? c.wire.instructedAmount?.currency ?? c.wire.settledAmount.currency,
		expectedSettlementCurrency: inv?.expectedSettlementCurrency ?? c.wire.settledAmount.currency,
		contractedChargeBearer: inv?.contractedChargeBearer ?? c.wire.chargeBearer ?? "SHA",
		withholdingTaxRateBps: taxRateBps,
		withholdingTaxSource: taxSource,
		taxCountry,
		taxPolicyVersionId,
		withholdingTaxMinor: 0,
		lineItemCheckPassed: true,
		lineItemComputedMinor: inv?.expectedAmount.amountMinor ?? 0,
		clauseBreachDetected: false,
		clauseSummary: inv
			? "Synthesized fallback terms summary from supplied case record."
			: "No invoice supplied; contract clause verification skipped.",
		missingFields,
		assumptions,
		warnings: ["TermsAgent assessment was unavailable; fallback record synthesized from supplied case metadata."],
		sourceRefs: inv?.sourceRefs ?? [],
	}
}

export function synthesizeFallbackFx(c: SettlementCase): FxAssessment {
	const from = c.wire.instructedAmount?.currency ?? c.invoice?.expectedAmount.currency ?? c.wire.settledAmount.currency
	const to = c.wire.settledAmount.currency
	const sameCurrency = from.toUpperCase() === to.toUpperCase()
	const grossMinor = c.wire.instructedAmount?.amountMinor ?? c.invoice?.expectedAmount.amountMinor ?? c.wire.settledAmount.amountMinor
	return {
		caseId: c.caseId,
		rateRecord: {
			from,
			to,
			requestedDate: c.wire.valueDate,
			ecbRateDate: c.wire.valueDate,
			midMarketRate: 1,
			source: sameCurrency ? "same_currency_parity" : "bundled_ecb_cache",
			sourceUrl: "https://www.frankfurter.app/",
		},
		midMarketExpectedMinor: grossMinor,
		fxSpreadLossMinor: 0,
		fxSpreadBps: 0,
		corridorBenchmarkBps: c.wire.platformName && c.wire.platformName !== "direct_bank" ? 50 : 35,
		corridorStatus: "TRANSPARENT",
		missingFields: sameCurrency ? [] : ["fx.ecbBenchmarkRate"],
		assumptions: sameCurrency
			? ["Same-currency corridor evaluated at 1.0 parity."]
			: ["Cross-currency FX benchmark did not run; spread set to 0 as unverified placeholder."],
		warnings: sameCurrency
			? undefined
			: ["FxBenchmarkAgent did not evaluate cross-currency rate; FX spread figure is unverified."],
		sourceRefs: [],
	}
}

export function synthesizeFallbackWire(c: SettlementCase): WireAssessment {
	const to = c.wire.settledAmount.currency
	const sumSameCcy = (items: Array<{ amountMinor: number; currency: string }>) =>
		items.reduce((sum, item) => sum + (item.currency.toUpperCase() === to.toUpperCase() ? item.amountMinor : 0), 0)
	const senderFeesMinor = sumSameCcy(c.wire.senderCharges)
	const receiverFeesMinor = sumSameCcy(c.wire.receiverCharges)
	const repairFeeMinor = c.wire.repairFee && c.wire.repairFee.currency.toUpperCase() === to.toUpperCase() ? c.wire.repairFee.amountMinor : 0
	const platformFeeMinor = c.wire.platformFee && c.wire.platformFee.currency.toUpperCase() === to.toUpperCase() ? c.wire.platformFee.amountMinor : 0
	const totalDeductedMinor = receiverFeesMinor + repairFeeMinor + platformFeeMinor
	const missingFields: string[] = []
	if (c.missingFields?.includes("wire.senderCharges/receiverCharges")) {
		missingFields.push("wire.senderCharges/receiverCharges")
	}
	return {
		caseId: c.caseId,
		wireId: c.wire.wireId,
		matchedInvoiceId: c.invoice?.invoiceId,
		isOrphan: !c.wire.remittanceInfo || c.wire.remittanceInfo.trim().length === 0,
		normalizedSenderFeesMinor: senderFeesMinor,
		normalizedReceiverFeesMinor: receiverFeesMinor,
		normalizedRepairFeeMinor: repairFeeMinor,
		normalizedPlatformFeeMinor: platformFeeMinor,
		normalizedTotalDeductedFeesMinor: totalDeductedMinor,
		splitPaymentCount: 1 + (c.candidateWires?.length ?? 0),
		splitTotalSettledMinor: c.wire.settledAmount.amountMinor,
		missingFields,
		warnings: ["WireDetectiveAgent assessment was unavailable; fees summed directly from supplied wire payload."],
		sourceRefs: c.wire.sourceRefs ?? [],
	}
}

export function synthesizeFallbackAnomaly(c: SettlementCase): AnomalyAssessment {
	return {
		caseId: c.caseId,
		classification: "NONE",
		duplicateWireIds: [c.wire.wireId],
		duplicateCount: 1 + (c.candidateWires?.length ?? 0),
		vendorBankChanged: false,
		complianceFlags: [],
		warnings: ["DuplicateAnomalyAgent was not run or did not return structured results; anomaly screening skipped."],
		sourceRefs: [],
	}
}
