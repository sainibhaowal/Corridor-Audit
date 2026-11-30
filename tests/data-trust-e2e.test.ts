import assert from "node:assert/strict"
import test from "node:test"
import { normalizeInboundPayloadToCases } from "../src/core/ingest/normalize-upload"
import { buildLeakBreakdownModel, buildSmoothSvgPath, buildTrendModel, computeNiceScale } from "../src/components/corridor-analytics-model"
import { deriveVerdictBrief } from "../src/components/live-run-model"
import { normalizeStreamingMarkdown } from "../src/components/markdown-content"
import { buildVerdictPdf, buildVerdictsCsv, buildVerdictTxt } from "../src/core/reports/export-formats"
import { CorridorState, initializeRuntime, resolveRuntime } from "../src/runtime/corridor-runtime"

function getOrInitRuntimeState(): CorridorState {
	try {
		return resolveRuntime().state
	} catch {
		const state = new CorridorState()
		initializeRuntime({ state })
		return state
	}
}
import { SettlementGateInterceptionHandler } from "../src/runtime/interception/settlement-gate"
import { auditTools, computeCaseAuditNumbers } from "../src/runtime/tools/audit-tools"
import { anomalyTools } from "../src/runtime/tools/anomaly-tools"
import { fxTools } from "../src/runtime/tools/fx-tools"
import { termsTools } from "../src/runtime/tools/terms-tools"
import { wireTools } from "../src/runtime/tools/wire-tools"

function findTool<T extends { name: string }>(tools: T[], name: string): T {
	const found = tools.find((t) => t.name === name)
	assert.ok(found, `Missing tool ${name}`)
	return found
}

test("partial external JSON ingests as incomplete with missingFields instead of failing", () => {
	const [settlementCase] = normalizeInboundPayloadToCases({
		filename: "erp-partial.json",
		format: "json",
		content: JSON.stringify({
			caseId: "PARTIAL-JSON-001",
			invoice: {
				invoiceId: "INV-PARTIAL-1",
				vendorIban: "",
				expectedAmount: { amountMinor: 50000, currency: "USD" },
				sourceRefs: [{ sourceType: "invoice", recordId: "INV-PARTIAL-1", field: "amount", rawExcerpt: "USD 500.00", url: "" }],
			},
			wire: {
				wireId: "WIRE-PARTIAL-1",
				settledAmount: { amountMinor: 48500, currency: "USD" },
				senderCharges: [],
				receiverCharges: [{ amountMinor: 1500, currency: "USD" }],
				sourceRefs: [{ sourceType: "bank_csv", recordId: "WIRE-PARTIAL-1", field: "settled", rawExcerpt: "USD 485.00" }],
			},
		}),
	})

	assert.equal(settlementCase.settlementEvidence, "incomplete")
	assert.equal(settlementCase.wire.format, "bank_csv")
	assert.ok(settlementCase.missingFields?.includes("invoice.contractedChargeBearer"))
	assert.ok(settlementCase.missingFields?.includes("wire.valueDate"))
	assert.ok(settlementCase.missingFields?.includes("wire.format"))
	assert.ok((settlementCase.assumptions?.length ?? 0) >= 1)
})

test("Lead Auditor & specialist tools finalize partial/incomplete evidence without crashing and report full DataTrustReport", async () => {
	const state = getOrInitRuntimeState()

	const [partialCase] = normalizeInboundPayloadToCases({
		filename: "partial-corridor.json",
		format: "json",
		content: JSON.stringify({
			caseId: "TRUST-E2E-001",
			invoice: {
				invoiceId: "INV-TRUST-1",
				vendorOrClient: "Nordic SaaS Oy",
				issueDate: "2026-11-20",
				dueDate: "2026-11-30",
				expectedAmount: { amountMinor: 50000, currency: "USD" },
				expectedSettlementCurrency: "USD",
				sourceRefs: [{ sourceType: "invoice", recordId: "INV-TRUST-1", field: "total", rawExcerpt: "USD 500.00" }],
			},
			wire: {
				wireId: "WIRE-TRUST-1",
				valueDate: "2026-11-25",
				settledAmount: { amountMinor: 48500, currency: "USD" },
				senderCharges: [],
				receiverCharges: [{ amountMinor: 1500, currency: "USD" }],
				sourceRefs: [{ sourceType: "bank_csv", recordId: "WIRE-TRUST-1", field: "credit", rawExcerpt: "USD 485.00" }],
			},
		}),
	})

	state.registerCase(partialCase)
	state.delegateSubagents(partialCase.caseId, ["terms", "wire", "anomaly"])

	// Run TermsAgent tools on missing contractedChargeBearer & missing IBAN/BIC
	await findTool(termsTools, "get_invoice_record").invoke({ caseId: partialCase.caseId })
	await findTool(termsTools, "validate_iban_bic_format").invoke({ caseId: partialCase.caseId })
	await findTool(termsTools, "compute_tax_withholding").invoke({ caseId: partialCase.caseId })
	const clauseOut = (await findTool(termsTools, "evaluate_fee_clause").invoke({ caseId: partialCase.caseId })) as {
		clauseBreachDetected: boolean
		summary: string
	}
	assert.equal(clauseOut.clauseBreachDetected, false)
	assert.match(clauseOut.summary, /not supplied/i)

	// Run WireDetectiveAgent tools
	await findTool(wireTools, "parse_wire_record").invoke({ caseId: partialCase.caseId })
	await findTool(wireTools, "detect_repair_and_lifting_fees").invoke({ caseId: partialCase.caseId })

	// Run DuplicateAnomalyAgent bank-change check with missing account history
	const bankOut = (await findTool(anomalyTools, "check_vendor_bank_change").invoke({ caseId: partialCase.caseId })) as {
		accountComparisonPerformed: boolean
		summary: string
	}
	assert.equal(bankOut.accountComparisonPerformed, false)
	assert.match(bankOut.summary, /missing/i)

	// Note: FxBenchmarkAgent intentionally skipped (same-currency USD -> USD)
	const calc = computeCaseAuditNumbers(state, partialCase.caseId)
	assert.ok(calc)
	assert.equal(calc.observedEvidence, false)
	assert.equal(calc.dataTrust.level, "UNVERIFIED_ESTIMATE")
	assert.ok(calc.dataTrust.evaluatedChecks.includes("terms"))
	assert.ok(calc.dataTrust.evaluatedChecks.includes("wire"))
	assert.equal(calc.dataTrust.skippedChecks.includes("fx"), false)

	// Settlement gate must not halt incomplete/unverified cases on OUR violation
	const gate = new SettlementGateInterceptionHandler()
	const shouldPause = gate.isSatisfiedBy({
		nextStateId: "function_call",
		input: {
			call: {
				name: "finalize_settlement_action",
				args: JSON.stringify({ caseId: partialCase.caseId, actionType: "AUTO_FROM_AUDIT" }),
			},
		},
	} as never)
	assert.equal(shouldPause, false)

	// Verify balance + finalize must succeed cleanly with honest EVIDENCE_INCOMPLETE verdict
	const balance = (await findTool(auditTools, "verify_settlement_balance").invoke({ caseId: partialCase.caseId })) as {
		dataTrust: { level: string; missingFields: string[] }
		unexplainedVarianceMinor: number
	}
	assert.equal(balance.unexplainedVarianceMinor, 0)
	assert.equal(balance.dataTrust.level, "UNVERIFIED_ESTIMATE")

	const finalized = (await findTool(auditTools, "finalize_settlement_action").invoke({
		caseId: partialCase.caseId,
		actionType: "AUTO_FROM_AUDIT",
	})) as { status: string; verdict: NonNullable<ReturnType<typeof state.auditByCaseId.get>> }

	assert.equal(finalized.status, "EVIDENCE_INCOMPLETE")
	assert.equal(finalized.verdict.dataTrust?.level, "UNVERIFIED_ESTIMATE")
	assert.match(finalized.verdict.plainEnglishSummary, /### Finding/)
	assert.match(finalized.verdict.plainEnglishSummary, /### Key Audit Breakdown/)
	assert.match(finalized.verdict.plainEnglishSummary, /### Evidence & Data Trust/)
	assert.ok(finalized.verdict.dataTrust?.missingFields.includes("invoice.contractedChargeBearer"))
	assert.ok(finalized.verdict.dataTrust?.missingFields.includes("invoice.vendorIban"))
	assert.ok(finalized.verdict.dataTrust?.missingFields.includes("invoice.priorAccountRef"))
	assert.equal(finalized.verdict.disputeNotice, undefined)

	// Verify export formats surface dataTrust cleanly
	const txt = buildVerdictTxt(finalized.verdict)
	const csv = buildVerdictsCsv([finalized.verdict])
	const pdf = buildVerdictPdf(finalized.verdict)
	assert.match(txt, /UNVERIFIED_ESTIMATE/)
	assert.match(txt, /invoice\.contractedChargeBearer/)
	assert.match(csv, /UNVERIFIED_ESTIMATE/)
	assert.ok(pdf.byteLength > 200)
})

test("FX cross-currency with observed data records PARTIAL_WITH_ASSUMPTIONS when bankAppliedRate omitted", async () => {
	const state = getOrInitRuntimeState()

	const [observedNoRate] = normalizeInboundPayloadToCases({
		filename: "fx-no-bank-rate.json",
		format: "json",
		content: JSON.stringify({
			caseId: "TRUST-FX-002",
			invoice: {
				invoiceId: "INV-FX-2",
				vendorOrClient: "Berlin Studio GmbH",
				vendorIban: "DE89370400440532013000",
				vendorBic: "COBADEFFXXX",
				issueDate: "2026-11-20",
				dueDate: "2026-11-30",
				expectedAmount: { amountMinor: 100000, currency: "EUR" },
				expectedSettlementCurrency: "USD",
				contractedChargeBearer: "SHA",
				withholdingTaxRateBps: 0,
				sourceRefs: [{ sourceType: "invoice", recordId: "INV-FX-2", field: "amount", rawExcerpt: "EUR 1000.00" }],
			},
			wire: {
				wireId: "WIRE-FX-2",
				format: "bank_csv",
				valueDate: "2026-11-25",
				settledAmount: { amountMinor: 104000, currency: "USD" },
				senderCharges: [],
				receiverCharges: [],
				remittanceInfo: "INV-FX-2",
				sourceRefs: [{ sourceType: "bank_csv", recordId: "WIRE-FX-2", field: "credit", rawExcerpt: "USD 1040.00" }],
			},
		}),
	})

	state.registerCase(observedNoRate)
	await findTool(termsTools, "get_invoice_record").invoke({ caseId: observedNoRate.caseId })
	await findTool(termsTools, "evaluate_fee_clause").invoke({ caseId: observedNoRate.caseId })
	await findTool(fxTools, "fetch_ecb_mid_market_rate").invoke({ caseId: observedNoRate.caseId })
	await findTool(fxTools, "compute_fx_spread_minor").invoke({ caseId: observedNoRate.caseId })
	await findTool(wireTools, "parse_wire_record").invoke({ caseId: observedNoRate.caseId })
	await findTool(wireTools, "detect_repair_and_lifting_fees").invoke({ caseId: observedNoRate.caseId })

	const finalized = (await findTool(auditTools, "finalize_settlement_action").invoke({
		caseId: observedNoRate.caseId,
		actionType: "AUTO_FROM_AUDIT",
	})) as { verdict: NonNullable<ReturnType<typeof state.auditByCaseId.get>> }

	assert.equal(finalized.verdict.dataTrust?.observedEvidence, true)
	assert.equal(finalized.verdict.dataTrust?.level, "PARTIAL_WITH_ASSUMPTIONS")
	assert.ok(finalized.verdict.dataTrust?.missingFields.includes("wire.bankAppliedRate"))
})

test("deriveVerdictBrief formats legacy unformatted paragraphs into aligned rows and clean headline", () => {
	const legacyBrief = deriveVerdictBrief({
		caseId: "CASE-2026-002",
		invoiceId: "INV-2026-002",
		wireId: "MT103-002",
		provenance: { appVersion: "0.4.0", sourceRevision: "abc", workingTree: "clean", auditRulesVersion: "2026.11" },
		status: "RECOVERABLE_FEE_VIOLATION",
		plainEnglishSummary:
			"Audit of CASE-2026-002 (EUR corridor). Terms and wire both specify OUR charge bearer, yet MT103 :71G shows a €25.00 deduction. Data trust: PARTIAL_WITH_ASSUMPTIONS. Settlement replay shows actual net €3,475.00. Citations: 9 SourceRef entries.",
		numbers: {
			invoicedMinor: 350000,
			invoicedCurrency: "EUR",
			midMarketEquivalentMinor: 350000,
			settledMinor: 347500,
			settledCurrency: "EUR",
			fxSpreadLossMinor: 0,
			fxSpreadBps: 0,
			liftingAndRepairFeesMinor: 2500,
			platformFeeMinor: 0,
			withholdingTaxMinor: 37000,
			recoverableFeeMinor: 2500,
			unexplainedVarianceMinor: -37000,
		},
		replay: { actualNetMinor: 347500, optimalTransparentNetMinor: 313000, totalLeakMinor: 0, totalLeakBps: 0 },
		sourceRefs: [],
		disclaimer: "Synthetic/public data demonstration only. Not financial or legal advice.",
		completedAt: "2026-11-30T10:00:00.000Z",
	})

	assert.match(legacyBrief.headline, /^Terms and wire both specify OUR/)
	assert.equal(legacyBrief.headline.includes("Citations:"), false)
	assert.equal(legacyBrief.rows.length, 8)
	assert.equal(legacyBrief.rows.find((r) => r.label === "FX & corridor")?.value, "Same-currency parity (EUR)")
	assert.equal(legacyBrief.rows.find((r) => r.label === "Recoverable flag")?.tone, "bad")
})

test("normalizeStreamingMarkdown balances open inline formatting tokens for real-time card streaming", () => {
	assert.equal(normalizeStreamingMarkdown("The remittance **INV-DEMO"), "The remittance **INV-DEMO**")
	assert.equal(normalizeStreamingMarkdown("Check rate `1.0842"), "Check rate `1.0842`")
	assert.equal(normalizeStreamingMarkdown("Clean **INV-DEMO-26001** text."), "Clean **INV-DEMO-26001** text.")
})

test("corridor analytics model builds nice Y-axis headroom, smooth curve paths, and attribution breakdown", () => {
	const scale = computeNiceScale(88, 4)
	assert.ok(scale.maxScale >= 88 * 1.14)
	assert.equal(scale.values.length, 5)
	assert.equal(scale.ratios[0], 0)
	assert.equal(scale.ratios[4], 1)

	const path = buildSmoothSvgPath([
		{ x: 40, y: 40 },
		{ x: 500, y: 200 },
		{ x: 960, y: 120 },
	])
	assert.match(path, /^M 40\.00 40\.00 C /)
	assert.ok(path.includes("960.00 120.00"))

	const baseNumbers = {
		invoicedMinor: 500000,
		invoicedCurrency: "EUR",
		midMarketEquivalentMinor: 540000,
		settledMinor: 520000,
		settledCurrency: "USD",
		fxSpreadLossMinor: 15000,
		fxSpreadBps: 278,
		liftingAndRepairFeesMinor: 2500,
		platformFeeMinor: 500,
		withholdingTaxMinor: 0,
		recoverableFeeMinor: 2500,
		unexplainedVarianceMinor: 2000,
	}
	const baseProvenance = { appVersion: "0.4.0", sourceRevision: "abc", workingTree: "clean" as const, auditRulesVersion: "2026.11" }
	const verdicts = [
		{
			caseId: "CASE-2026-001",
			invoiceId: "INV-1",
			wireId: "W-1",
			provenance: baseProvenance,
			status: "RECOVERABLE_FEE_VIOLATION" as const,
			plainEnglishSummary: "Summary 1",
			numbers: baseNumbers,
			replay: { actualNetMinor: 520000, optimalTransparentNetMinor: 538000, totalLeakMinor: 18000, totalLeakBps: 333 },
			sourceRefs: [],
			disclaimer: "Synthetic/public data demonstration only. Not financial or legal advice." as const,
			completedAt: "2026-11-30T10:00:00.000Z",
		},
		{
			caseId: "CASE-2026-002",
			invoiceId: "INV-2",
			wireId: "W-2",
			provenance: baseProvenance,
			status: "CLEAN" as const,
			plainEnglishSummary: "Summary 2",
			numbers: { ...baseNumbers, fxSpreadLossMinor: 0, fxSpreadBps: 0, liftingAndRepairFeesMinor: 0, platformFeeMinor: 0, recoverableFeeMinor: 0 },
			replay: { actualNetMinor: 540000, optimalTransparentNetMinor: 540000, totalLeakMinor: 0, totalLeakBps: 0 },
			sourceRefs: [],
			disclaimer: "Synthetic/public data demonstration only. Not financial or legal advice." as const,
			completedAt: "2026-11-30T11:00:00.000Z",
		},
	]

	const trend = buildTrendModel(verdicts, "leakBps")
	assert.equal(trend.points.length, 2)
	assert.equal(trend.peak, 333)
	assert.equal(trend.points[0].corridor, "EUR→USD")
	assert.ok(trend.maxScale > 333)

	const breakdown = buildLeakBreakdownModel(verdicts)
	assert.equal(breakdown.total, 20500)
	assert.equal(breakdown.items.find((i) => i.key === "fx")?.minor, 15000)
	assert.equal(breakdown.items.find((i) => i.key === "recoverable")?.minor, 2500)
})
