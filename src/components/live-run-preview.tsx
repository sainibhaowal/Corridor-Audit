"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import type { AuditVerdict, PendingBreakpointDecision, TrajectoryEvent } from "@/core/types"
import type { AgentRunState, CaseStreamEntry, ToolRunState } from "./corridor-types"
import { LiveRunConsole } from "./live-run-console"

interface PreviewData {
	entries: Record<string, CaseStreamEntry>
	order: string[]
}

function buildScenarios(): PreviewData {
	const base = Date.now() - 1_000
	let sequence = 0
	const at = (offsetMs: number) => new Date(base + offsetMs).toISOString()
	const evt = (
		caseId: string,
		offsetMs: number,
		partial: Omit<TrajectoryEvent, "id" | "caseId" | "timestamp">,
	): TrajectoryEvent => ({
		id: `${caseId}-preview-${(sequence += 1)}`,
		caseId,
		timestamp: at(offsetMs),
		...partial,
	})
	const tool = (
		callId: string,
		toolName: string,
		status: string,
		durationMs: number | null,
		args: unknown,
		result?: unknown,
	): ToolRunState => ({
		callId,
		toolName,
		status,
		durationMs,
		argsJson: JSON.stringify(args),
		resultJson: result === undefined ? undefined : JSON.stringify(result),
	})
	const agent = (
		name: string,
		status: AgentRunState["status"],
		startedOffset: number,
		finishedOffset: number | undefined,
		options: {
			streamText?: string
			finalText?: string
			tools?: Record<string, ToolRunState>
			error?: string
			failureSource?: string
		} = {},
	): AgentRunState => {
		const startedAt = base + startedOffset
		const finishedAt = finishedOffset === undefined ? undefined : base + finishedOffset
		return {
			name,
			status,
			startedAt,
			finishedAt,
			segments: finishedAt === undefined ? [{ startedAt }] : [{ startedAt, endedAt: finishedAt }],
			elapsed: finishedAt === undefined ? "0.0s" : `${Math.max(0, (finishedAt - startedAt) / 1000).toFixed(1)}s`,
			thinking: status === "running",
			reasoning: "",
			streamText: options.streamText ?? "",
			finalText: options.finalText ?? "",
			tools: options.tools ?? {},
			error: options.error,
			failureSource: options.failureSource,
		}
	}
	const idleAgent = (name: string): AgentRunState => agent(name, "idle", 0, 0)

	const liveCaseId = "CSV-0006"
	const livePending: PendingBreakpointDecision | null = null
	const liveAgents: Record<string, AgentRunState> = {
		AuditorAgent: agent("AuditorAgent", "running", -42_000, undefined, {
			streamText:
				"Cross-checking the cent proof. FX and fee deductions reconcile to €47,905.20, leaving €595.00 total leak. I will not finalize until wire forensics returns the remittance match.",
		}),
		FxBenchmarkAgent: agent("FxBenchmarkAgent", "done", -38_000, -11_000, {
			finalText:
				"ECB mid-market on 28 Nov is 1.0000 EUR/EUR. The platform applied a 25.3 bps equivalent spread, costing €122.50 on €48,500.",
			tools: {
				"fx-rate": tool("fx-rate", "fetch_ecb_mid_market_rate", "ok", 940, { base: "EUR", quote: "EUR" }, {
					summary: "ECB reference 1.0000 EUR/EUR (28 Nov 2026).",
					rate: 1,
				}),
				"fx-spread": tool("fx-spread", "compute_fx_spread_minor", "ok", 320, { invoicedMinor: 4_850_000, settledMinor: 4_790_520 }, {
					summary: "Applied rate implies 25.3 bps spread, €122.50 loss.",
					fxSpreadBps: 25.3,
					fxSpreadLossMinor: 12_250,
				}),
			},
		}),
		WireDetectiveAgent: agent("WireDetectiveAgent", "running", -37_000, undefined, {
			streamText:
				"Parsing the payout confirmation… receiver fee €18.00, repair fee €12.50, platform fee €9.90. Matching remittance reference WISE-RAW-DEMO-001.",
			tools: {
				"wire-parse": tool("wire-parse", "parse_wire_record", "ok", 680, { wireId: "WISE-RAW-DEMO-001" }, {
					summary: "Payout parsed: €47,905.20 settled against €48,500 invoiced.",
					deductedFeesMinor: 4_040,
				}),
				"wire-fees": tool("wire-fees", "detect_repair_and_lifting_fees", "ok", 510, { wireId: "WISE-RAW-DEMO-001" }, {
					summary: "€18.00 receiver fee, €12.50 repair fee, €9.90 platform fee identified.",
					normalizedReceiverFeesMinor: 1_800,
					normalizedRepairFeeMinor: 1_250,
				}),
				"wire-match": tool("wire-match", "match_orphan_wire", "running", null, {
					caseId: liveCaseId,
					remittanceHint: "WISE-RAW-DEMO-001",
				}),
			},
		}),
		TermsAgent: idleAgent("TermsAgent"),
		DuplicateAnomalyAgent: idleAgent("DuplicateAnomalyAgent"),
	}
	const liveEvents: TrajectoryEvent[] = [
		evt(liveCaseId, -42_000, {
			kind: "case.queued",
			text: "Audit run 7f3a19c2 queued for lead planning. Specialist selection has not happened yet.",
			status: "queued",
		}),
		evt(liveCaseId, -41_000, {
			kind: "phase.changed",
			phase: "LEAD AGENT PLANNING",
			text: "AuditorAgent is reading the case and selecting the minimum specialist team.",
		}),
		evt(liveCaseId, -40_500, { kind: "agent.started", agentName: "AuditorAgent" }),
		evt(liveCaseId, -40_000, {
			kind: "tool.started",
			agentName: "AuditorAgent",
			toolName: "delegate_subagents",
			callId: "delegate-live",
			argsJson: JSON.stringify({ caseId: liveCaseId, roles: ["fx", "wire"], rationale: "Same-currency Wise payout" }),
		}),
		evt(liveCaseId, -39_000, {
			kind: "tool.completed",
			agentName: "AuditorAgent",
			toolName: "delegate_subagents",
			callId: "delegate-live",
			status: "ok",
			durationMs: 1_180,
			resultJson: JSON.stringify({
				delegated: true,
				hiredRoles: ["fx", "wire"],
				summary: "Hired FX Benchmark and Wire Forensics.",
			}),
		}),
		evt(liveCaseId, -38_800, {
			kind: "phase.changed",
			phase: "PHASE 1 · 2 PARALLEL SUBAGENTS HIRED",
			text: "AuditorAgent hired [fx, wire] — same-currency payout, so terms and anomaly are not required.",
		}),
		evt(liveCaseId, -38_700, {
			kind: "subagents.delegated",
			phase: "PHASE 1 · 2 PARALLEL SUBAGENTS HIRED",
			agentName: "AuditorAgent",
			text: "AuditorAgent hired [fx, wire] — same-currency payout, so terms and anomaly are not required.",
			payload: { caseInfo: { caseId: liveCaseId, expectedRoles: ["fx", "wire"] } },
		}),
		evt(liveCaseId, -38_000, { kind: "agent.started", agentName: "FxBenchmarkAgent" }),
		evt(liveCaseId, -37_000, { kind: "agent.started", agentName: "WireDetectiveAgent" }),
		evt(liveCaseId, -35_000, {
			kind: "tool.completed",
			agentName: "FxBenchmarkAgent",
			toolName: "fetch_ecb_mid_market_rate",
			callId: "fx-rate",
			status: "ok",
			durationMs: 940,
			argsJson: JSON.stringify({ base: "EUR", quote: "EUR" }),
			resultJson: JSON.stringify({ summary: "ECB reference 1.0000 EUR/EUR (28 Nov 2026).", rate: 1 }),
		}),
		evt(liveCaseId, -32_000, {
			kind: "tool.completed",
			agentName: "FxBenchmarkAgent",
			toolName: "compute_fx_spread_minor",
			callId: "fx-spread",
			status: "ok",
			durationMs: 320,
			resultJson: JSON.stringify({
				summary: "Applied rate implies 25.3 bps spread, €122.50 loss.",
				fxSpreadBps: 25.3,
				fxSpreadLossMinor: 12_250,
			}),
		}),
		evt(liveCaseId, -29_000, {
			kind: "agent.completed",
			agentName: "FxBenchmarkAgent",
			text: "ECB mid-market on 28 Nov is 1.0000 EUR/EUR. The platform applied a 25.3 bps equivalent spread, costing €122.50 on €48,500.",
		}),
		evt(liveCaseId, -26_000, {
			kind: "tool.completed",
			agentName: "WireDetectiveAgent",
			toolName: "parse_wire_record",
			callId: "wire-parse",
			status: "ok",
			durationMs: 680,
			resultJson: JSON.stringify({
				summary: "Payout parsed: €47,905.20 settled against €48,500 invoiced.",
				deductedFeesMinor: 4_040,
			}),
		}),
		evt(liveCaseId, -20_000, {
			kind: "tool.completed",
			agentName: "WireDetectiveAgent",
			toolName: "detect_repair_and_lifting_fees",
			callId: "wire-fees",
			status: "ok",
			durationMs: 510,
			resultJson: JSON.stringify({
				summary: "€18.00 receiver fee, €12.50 repair fee, €9.90 platform fee identified.",
				normalizedReceiverFeesMinor: 1_800,
				normalizedRepairFeeMinor: 1_250,
			}),
		}),
		evt(liveCaseId, -16_000, {
			kind: "overlap.updated",
			payload: {
				overlaps: [
					{ left: "Terms (SHA)", relation: "contradicts", right: "Wire (-€30.50)", tone: "bad" },
					{ left: "ECB (1.0000)", relation: "in_sync", right: "FX spread (-€122.50)", tone: "warn" },
				],
			},
		}),
		evt(liveCaseId, -12_000, {
			kind: "tool.started",
			agentName: "WireDetectiveAgent",
			toolName: "match_orphan_wire",
			callId: "wire-match",
			argsJson: JSON.stringify({ caseId: liveCaseId, remittanceHint: "WISE-RAW-DEMO-001" }),
		}),
		evt(liveCaseId, -7_000, {
			kind: "agent.stream",
			agentName: "AuditorAgent",
			text: "Cross-checking the cent proof. FX and fee deductions reconcile to €47,905.20, leaving €595.00 total leak.",
		}),
	]

	const gateCaseId = "CSV-0012"
	const gatePending: PendingBreakpointDecision = {
		approvalId: "apr-preview-001",
		caseId: gateCaseId,
		agentName: "AuditorAgent",
		toolName: "finalize_settlement_action",
		actionType: "settlement_finalization",
		question:
			"A €186.40 recoverable fee discrepancy was found under a SHA clause. Approve issuing the review request and writing the ledger entry?",
		proofLine: "€3,200.00 invoiced − €2,741.60 settled − €12.00 FX spread = €186.40 unexplained",
		recoverableMinor: 18_640,
		currency: "EUR",
		argsJson: JSON.stringify({
			caseId: gateCaseId,
			action: "issue_review_request",
			recoverableMinor: 18_640,
			currency: "EUR",
			clause: "SHA",
		}),
		riskLabel: "Recoverable fee discrepancy",
		createdAt: at(-96_000),
	}
	const gateAgents: Record<string, AgentRunState> = {
		AuditorAgent: agent("AuditorAgent", "paused", -137_000, -96_000, {
			streamText: "The cent proof leaves €186.40 recoverable. I need operator authorization before issuing the review request.",
		}),
		TermsAgent: agent("TermsAgent", "done", -133_000, -124_000, {
			finalText: "Contract is SHA. IBAN and BIC are valid. No withholding tax applies for this corridor.",
			tools: {
				"terms-iban": tool("terms-iban", "validate_iban_bic_format", "ok", 210, { iban: "DE89…", bic: "COBADEFF" }, {
					summary: "IBAN and BIC valid; SHA clause detected.",
					ibanValid: true,
					bicValid: true,
				}),
				"terms-tax": tool("terms-tax", "compute_tax_withholding", "ok", 180, { country: "DE" }, {
					summary: "No withholding tax on this settlement.",
					withholdingTaxMinor: 0,
				}),
			},
		}),
		FxBenchmarkAgent: agent("FxBenchmarkAgent", "done", -132_000, -120_000, {
			finalText: "ECB mid-market implies €2,940.00. The platform applied 41.0 bps, a €12.00 spread.",
			tools: {
				"gate-fx": tool("gate-fx", "compute_fx_spread_minor", "ok", 380, { pair: "USD/EUR" }, {
					summary: "41.0 bps applied spread, €12.00 loss.",
					fxSpreadBps: 41,
					fxSpreadLossMinor: 1_200,
				}),
			},
		}),
		WireDetectiveAgent: agent("WireDetectiveAgent", "done", -131_000, -117_000, {
			finalText: "Receiver fees €9.50 and repair fee €5.50 were deducted despite SHA. Net settled €2,741.60.",
			tools: {
				"gate-wire": tool("gate-wire", "detect_repair_and_lifting_fees", "ok", 470, { wireId: "UPW-8842" }, {
					summary: "€9.50 receiver fee and €5.50 repair fee deducted.",
					normalizedReceiverFeesMinor: 950,
					normalizedRepairFeeMinor: 550,
				}),
			},
		}),
		DuplicateAnomalyAgent: idleAgent("DuplicateAnomalyAgent"),
	}
	const gateEvents: TrajectoryEvent[] = [
		evt(gateCaseId, -138_000, {
			kind: "case.queued",
			text: "Audit run 4b8c2e11 queued for lead planning.",
			status: "queued",
		}),
		evt(gateCaseId, -137_000, { kind: "phase.changed", phase: "LEAD AGENT PLANNING" }),
		evt(gateCaseId, -136_500, { kind: "agent.started", agentName: "AuditorAgent" }),
		evt(gateCaseId, -135_000, {
			kind: "tool.completed",
			agentName: "AuditorAgent",
			toolName: "delegate_subagents",
			callId: "gate-delegate",
			status: "ok",
			durationMs: 1_040,
			resultJson: JSON.stringify({
				delegated: true,
				hiredRoles: ["terms", "fx", "wire"],
				summary: "Hired Terms & Contract, FX Benchmark, Wire Forensics.",
			}),
		}),
		evt(gateCaseId, -134_000, {
			kind: "subagents.delegated",
			phase: "PHASE 1 · 3 PARALLEL SUBAGENTS HIRED",
			agentName: "AuditorAgent",
			text: "AuditorAgent hired [terms, fx, wire] — cross-currency platform payout with a fee clause.",
			payload: { caseInfo: { caseId: gateCaseId, expectedRoles: ["terms", "fx", "wire"] } },
		}),
		evt(gateCaseId, -133_000, { kind: "agent.started", agentName: "TermsAgent" }),
		evt(gateCaseId, -132_000, { kind: "agent.started", agentName: "FxBenchmarkAgent" }),
		evt(gateCaseId, -131_000, { kind: "agent.started", agentName: "WireDetectiveAgent" }),
		evt(gateCaseId, -128_000, {
			kind: "tool.completed",
			agentName: "TermsAgent",
			toolName: "validate_iban_bic_format",
			callId: "terms-iban",
			status: "ok",
			durationMs: 210,
			resultJson: JSON.stringify({ summary: "IBAN and BIC valid; SHA clause detected.", ibanValid: true, bicValid: true }),
		}),
		evt(gateCaseId, -124_000, {
			kind: "agent.completed",
			agentName: "TermsAgent",
			text: "Contract is SHA. IBAN and BIC are valid. No withholding tax applies for this corridor.",
		}),
		evt(gateCaseId, -122_000, {
			kind: "tool.completed",
			agentName: "FxBenchmarkAgent",
			toolName: "compute_fx_spread_minor",
			callId: "gate-fx",
			status: "ok",
			durationMs: 380,
			resultJson: JSON.stringify({ summary: "41.0 bps applied spread, €12.00 loss.", fxSpreadBps: 41, fxSpreadLossMinor: 1_200 }),
		}),
		evt(gateCaseId, -120_000, {
			kind: "agent.completed",
			agentName: "FxBenchmarkAgent",
			text: "ECB mid-market implies €2,940.00. The platform applied 41.0 bps, a €12.00 spread.",
		}),
		evt(gateCaseId, -119_000, {
			kind: "tool.completed",
			agentName: "WireDetectiveAgent",
			toolName: "detect_repair_and_lifting_fees",
			callId: "gate-wire",
			status: "ok",
			durationMs: 470,
			resultJson: JSON.stringify({
				summary: "€9.50 receiver fee and €5.50 repair fee deducted.",
				normalizedReceiverFeesMinor: 950,
				normalizedRepairFeeMinor: 550,
			}),
		}),
		evt(gateCaseId, -117_000, {
			kind: "agent.completed",
			agentName: "WireDetectiveAgent",
			text: "Receiver fees €9.50 and repair fee €5.50 were deducted despite SHA. Net settled €2,741.60.",
		}),
		evt(gateCaseId, -116_000, {
			kind: "overlap.updated",
			payload: {
				overlaps: [
					{ left: "Terms (SHA)", relation: "contradicts", right: "Wire (-€15.00)", tone: "bad" },
					{ left: "ECB (USD/EUR)", relation: "in_sync", right: "FX spread (-€12.00)", tone: "warn" },
				],
			},
		}),
		evt(gateCaseId, -115_000, { kind: "phase.changed", phase: "CROSS-CHECK · CENT PROOF" }),
		evt(gateCaseId, -108_000, {
			kind: "tool.completed",
			agentName: "AuditorAgent",
			toolName: "verify_settlement_balance",
			callId: "gate-balance",
			status: "ok",
			durationMs: 920,
			resultJson: JSON.stringify({
				summary: "Cent proof leaves €186.40 recoverable under the SHA clause.",
				recoverableMinor: 18_640,
			}),
		}),
		evt(gateCaseId, -96_000, {
			kind: "breakpoint.paused",
			agentName: "AuditorAgent",
			text: "Settlement gate paused: €186.40 recoverable fee discrepancy requires operator authorization.",
			payload: { pending: gatePending },
		}),
	]

	const verdictCaseId = "CSV-0003"
	const verdict: AuditVerdict = {
		caseId: verdictCaseId,
		invoiceId: "ACME-INV-4471",
		wireId: "MT103-ACME-4471",
		provenance: {
			appVersion: "0.2.0",
			sourceRevision: "preview",
			workingTree: "clean",
			auditRulesVersion: "2026.11",
		},
		status: "RECOVERABLE_FEE_VIOLATION",
		plainEnglishSummary:
			"The wire deducted €248.60 in correspondent and repair fees despite an OUR clause. €186.40 is recoverable from the sending bank; the remaining €62.20 is explainable FX spread.",
		numbers: {
			invoicedMinor: 124_000,
			invoicedCurrency: "GBP",
			midMarketEquivalentMinor: 144_500,
			settledMinor: 139_000,
			settledCurrency: "EUR",
			fxSpreadLossMinor: 6_220,
			fxSpreadBps: 43.1,
			liftingAndRepairFeesMinor: 24_860,
			platformFeeMinor: 0,
			withholdingTaxMinor: 0,
			recoverableFeeMinor: 18_640,
			unexplainedVarianceMinor: 0,
		},
		replay: {
			actualNetMinor: 139_000,
			optimalTransparentNetMinor: 163_860,
			totalLeakMinor: 24_860,
			totalLeakBps: 172,
		},
		sourceRefs: [],
		disputeNotice:
			"Dear Acme GmbH,\n\nOur reconciliation of invoice ACME-INV-4471 identified €186.40 in correspondent and repair fees deducted despite an OUR charge bearer clause. Please review and remit the recoverable amount.\n\nCorridorAudit",
		humanOverrideNote: "Operator approved the review request after verifying the SHA/OUR clause and wire fee breakdown.",
		disclaimer: "Synthetic/public data demonstration only. Not financial or legal advice.",
		completedAt: at(-284_000),
	}
	const verdictAgents: Record<string, AgentRunState> = {
		AuditorAgent: agent("AuditorAgent", "done", -359_000, -282_000, {
			finalText:
				"Verdict issued: RECOVERABLE_FEE_VIOLATION. €186.40 is recoverable under the OUR clause; the review request and ledger entry are ready.",
		}),
		TermsAgent: agent("TermsAgent", "done", -355_000, -340_000, {
			finalText: "OUR clause confirmed. IBAN and BIC valid. No withholding tax.",
		}),
		FxBenchmarkAgent: agent("FxBenchmarkAgent", "done", -354_000, -339_000, {
			finalText: "ECB mid-market equivalent is €1,445.00. Applied spread is 43.1 bps, €62.20.",
		}),
		WireDetectiveAgent: agent("WireDetectiveAgent", "done", -353_000, -338_000, {
			finalText: "€248.60 in lifting and repair fees deducted. €186.40 is recoverable under OUR.",
		}),
		DuplicateAnomalyAgent: agent("DuplicateAnomalyAgent", "done", -352_000, -337_000, {
			finalText: "No duplicate wires or beneficiary changes detected.",
		}),
	}
	const verdictEvents: TrajectoryEvent[] = [
		evt(verdictCaseId, -360_000, {
			kind: "case.queued",
			text: "Audit run 91d4c0aa queued for lead planning.",
			status: "queued",
		}),
		evt(verdictCaseId, -359_000, { kind: "phase.changed", phase: "LEAD AGENT PLANNING" }),
		evt(verdictCaseId, -358_500, { kind: "agent.started", agentName: "AuditorAgent" }),
		evt(verdictCaseId, -356_000, {
			kind: "tool.completed",
			agentName: "AuditorAgent",
			toolName: "delegate_subagents",
			callId: "verdict-delegate",
			status: "ok",
			durationMs: 1_260,
			resultJson: JSON.stringify({
				delegated: true,
				hiredRoles: ["terms", "fx", "wire", "anomaly"],
				summary: "Hired all four specialists for a cross-currency MT103.",
			}),
		}),
		evt(verdictCaseId, -355_500, {
			kind: "subagents.delegated",
			phase: "PHASE 1 · 4 PARALLEL SUBAGENTS HIRED",
			agentName: "AuditorAgent",
			text: "AuditorAgent hired [terms, fx, wire, anomaly] — cross-currency MT103 with a fee clause.",
			payload: { caseInfo: { caseId: verdictCaseId, expectedRoles: ["terms", "fx", "wire", "anomaly"] } },
		}),
		evt(verdictCaseId, -355_000, { kind: "agent.started", agentName: "TermsAgent" }),
		evt(verdictCaseId, -354_000, { kind: "agent.started", agentName: "FxBenchmarkAgent" }),
		evt(verdictCaseId, -353_000, { kind: "agent.started", agentName: "WireDetectiveAgent" }),
		evt(verdictCaseId, -352_000, { kind: "agent.started", agentName: "DuplicateAnomalyAgent" }),
		evt(verdictCaseId, -340_000, {
			kind: "agent.completed",
			agentName: "TermsAgent",
			text: "OUR clause confirmed. IBAN and BIC valid. No withholding tax.",
		}),
		evt(verdictCaseId, -339_000, {
			kind: "agent.completed",
			agentName: "FxBenchmarkAgent",
			text: "ECB mid-market equivalent is €1,445.00. Applied spread is 43.1 bps, €62.20.",
		}),
		evt(verdictCaseId, -338_000, {
			kind: "agent.completed",
			agentName: "WireDetectiveAgent",
			text: "€248.60 in lifting and repair fees deducted. €186.40 is recoverable under OUR.",
		}),
		evt(verdictCaseId, -337_000, {
			kind: "agent.completed",
			agentName: "DuplicateAnomalyAgent",
			text: "No duplicate wires or beneficiary changes detected.",
		}),
		evt(verdictCaseId, -330_000, { kind: "phase.changed", phase: "CROSS-CHECK · CENT PROOF" }),
		evt(verdictCaseId, -325_000, {
			kind: "breakpoint.paused",
			agentName: "AuditorAgent",
			text: "Settlement gate paused: €186.40 recoverable fee discrepancy requires operator authorization.",
			payload: {
				pending: {
					approvalId: "apr-preview-verdict",
					caseId: verdictCaseId,
					agentName: "AuditorAgent",
					toolName: "finalize_settlement_action",
					actionType: "settlement_finalization",
					question: "Approve the €186.40 recoverable fee claim and issue the review request?",
					proofLine: "€1,240.00 invoiced − €1,390.00 settled − €62.20 FX spread = €186.40 recoverable",
					recoverableMinor: 18_640,
					currency: "EUR",
					argsJson: JSON.stringify({ caseId: verdictCaseId, recoverableMinor: 18_640 }),
					riskLabel: "Recoverable fee discrepancy",
					createdAt: at(-325_000),
				},
			},
		}),
		evt(verdictCaseId, -300_000, {
			kind: "breakpoint.resolved",
			agentName: "AuditorAgent",
			text: "Operator approved the claim. The auditor resumed finalization.",
		}),
		evt(verdictCaseId, -295_000, {
			kind: "tool.completed",
			agentName: "AuditorAgent",
			toolName: "verify_settlement_balance",
			callId: "verdict-balance",
			status: "ok",
			durationMs: 1_040,
			resultJson: JSON.stringify({ summary: "Cent proof balanced with €186.40 recoverable.", recoverableMinor: 18_640 }),
		}),
		evt(verdictCaseId, -290_000, {
			kind: "tool.completed",
			agentName: "AuditorAgent",
			toolName: "simulate_corridor_replay",
			callId: "verdict-replay",
			status: "ok",
			durationMs: 1_320,
			resultJson: JSON.stringify({
				summary: "Transparent replay would have netted €1,638.60; actual net was €1,390.00.",
				totalLeakMinor: 24_860,
				totalLeakBps: 172,
			}),
		}),
		evt(verdictCaseId, -285_000, {
			kind: "tool.completed",
			agentName: "AuditorAgent",
			toolName: "finalize_settlement_action",
			callId: "verdict-finalize",
			status: "ok",
			durationMs: 880,
			resultJson: JSON.stringify({ summary: "Verdict written to the audit ledger.", status: verdict.status }),
		}),
		evt(verdictCaseId, -284_000, {
			kind: "audit.verdict",
			agentName: "AuditorAgent",
			text: verdict.plainEnglishSummary,
			payload: { verdict },
		}),
		evt(verdictCaseId, -283_000, {
			kind: "ledger.entry",
			text: "Verdict RECOVERABLE_FEE_VIOLATION written for CSV-0003. €186.40 recoverable.",
			status: "warn",
		}),
		evt(verdictCaseId, -282_000, {
			kind: "agent.completed",
			agentName: "AuditorAgent",
			text: "Verdict issued: RECOVERABLE_FEE_VIOLATION. €186.40 is recoverable under the OUR clause; the review request and ledger entry are ready.",
		}),
	]

	const entries: Record<string, CaseStreamEntry> = {
		[liveCaseId]: {
			caseId: liveCaseId,
			title: "WISE Payout (WISE-RAW-DEMO-001)",
			corridor: "EUR → EUR",
			channelLabel: "Wise · platform payout",
			phase: "PHASE 1 · 2 PARALLEL SUBAGENTS HIRED",
			startedAt: base - 42_000,
			expectedRoles: ["fx", "wire"],
			agents: liveAgents,
			events: liveEvents,
			overlaps: [
				{ left: "Terms (SHA)", relation: "contradicts", right: "Wire (-€30.50)", tone: "bad" },
				{ left: "ECB (1.0000)", relation: "in_sync", right: "FX spread (-€122.50)", tone: "warn" },
			],
			pending: livePending,
			verdict: null,
			technical: null,
			invoiced: { amountMinor: 4_850_000, currency: "EUR" },
			settled: { amountMinor: 4_790_520, currency: "EUR" },
			terms: {
				caseId: liveCaseId,
				invoiceId: "WISE-RAW-DEMO-001",
				expectedGrossMinor: 4_850_000,
				expectedCurrency: "EUR",
				expectedSettlementCurrency: "EUR",
				contractedChargeBearer: "SHA",
				withholdingTaxRateBps: 0,
				withholdingTaxSource: "invoice",
				taxCountry: "DE",
				taxPolicyVersionId: "preview",
				withholdingTaxMinor: 0,
				lineItemCheckPassed: true,
				lineItemComputedMinor: 4_850_000,
				ibanValid: true,
				bicValid: true,
				clauseBreachDetected: true,
				clauseSummary: "Receiver bears correspondent charges; platform deducted receiver and repair fees.",
				sourceRefs: [],
			},
			fx: {
				caseId: liveCaseId,
				rateRecord: {
					from: "EUR",
					to: "EUR",
					requestedDate: at(-40_000),
					ecbRateDate: at(-40_000),
					midMarketRate: 1,
					source: "same_currency_parity",
					sourceUrl: "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html",
				},
				midMarketExpectedMinor: 4_850_000,
				fxSpreadLossMinor: 12_250,
				fxSpreadBps: 25.3,
				corridorBenchmarkBps: 18,
				corridorStatus: "ELEVATED_SPREAD",
				sourceRefs: [],
			},
			wire: {
				caseId: liveCaseId,
				wireId: "WISE-RAW-DEMO-001",
				matchedInvoiceId: "WISE-RAW-DEMO-001",
				isOrphan: false,
				normalizedSenderFeesMinor: 0,
				normalizedReceiverFeesMinor: 1_800,
				normalizedRepairFeeMinor: 1_250,
				normalizedPlatformFeeMinor: 990,
				normalizedTotalDeductedFeesMinor: 4_040,
				splitPaymentCount: 1,
				splitTotalSettledMinor: 4_790_520,
				sourceRefs: [],
			},
			anomaly: null,
		},
		[gateCaseId]: {
			caseId: gateCaseId,
			title: "Upwork milestone payout (UPW-8842)",
			corridor: "USD → EUR",
			channelLabel: "Upwork · platform payout",
			phase: "CROSS-CHECK · CENT PROOF",
			startedAt: base - 138_000,
			expectedRoles: ["terms", "fx", "wire"],
			agents: gateAgents,
			events: gateEvents,
			overlaps: [
				{ left: "Terms (SHA)", relation: "contradicts", right: "Wire (-€15.00)", tone: "bad" },
				{ left: "ECB (USD/EUR)", relation: "in_sync", right: "FX spread (-€12.00)", tone: "warn" },
			],
			pending: gatePending,
			verdict: null,
			technical: null,
			invoiced: { amountMinor: 320_000, currency: "USD" },
			settled: { amountMinor: 274_160, currency: "EUR" },
			terms: {
				caseId: gateCaseId,
				invoiceId: "UPW-8842",
				expectedGrossMinor: 320_000,
				expectedCurrency: "USD",
				expectedSettlementCurrency: "EUR",
				contractedChargeBearer: "SHA",
				withholdingTaxRateBps: 0,
				withholdingTaxSource: "invoice",
				taxCountry: "DE",
				taxPolicyVersionId: "preview",
				withholdingTaxMinor: 0,
				lineItemCheckPassed: true,
				lineItemComputedMinor: 320_000,
				ibanValid: true,
				bicValid: true,
				clauseBreachDetected: true,
				clauseSummary: "SHA clause breached by €15.00 in receiver and repair fees.",
				sourceRefs: [],
			},
			fx: {
				caseId: gateCaseId,
				rateRecord: {
					from: "USD",
					to: "EUR",
					requestedDate: at(-132_000),
					ecbRateDate: at(-132_000),
					midMarketRate: 0.9188,
					source: "bundled_ecb_cache",
					sourceUrl: "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html",
				},
				midMarketExpectedMinor: 294_000,
				fxSpreadLossMinor: 1_200,
				fxSpreadBps: 41,
				corridorBenchmarkBps: 24,
				corridorStatus: "ELEVATED_SPREAD",
				sourceRefs: [],
			},
			wire: {
				caseId: gateCaseId,
				wireId: "UPW-8842",
				matchedInvoiceId: "UPW-8842",
				isOrphan: false,
				normalizedSenderFeesMinor: 0,
				normalizedReceiverFeesMinor: 950,
				normalizedRepairFeeMinor: 550,
				normalizedPlatformFeeMinor: 0,
				normalizedTotalDeductedFeesMinor: 1_500,
				splitPaymentCount: 1,
				splitTotalSettledMinor: 274_160,
				sourceRefs: [],
			},
			anomaly: null,
		},
		[verdictCaseId]: {
			caseId: verdictCaseId,
			title: "SaaS invoice settle · Acme GmbH",
			corridor: "GBP → EUR",
			channelLabel: "Bank transfer · MT103",
			phase: "VERDICT ISSUED",
			startedAt: base - 360_000,
			expectedRoles: ["terms", "fx", "wire", "anomaly"],
			agents: verdictAgents,
			events: verdictEvents,
			overlaps: [
				{ left: "Terms (OUR)", relation: "contradicts", right: "Wire (-€248.60)", tone: "bad" },
				{ left: "ECB (GBP/EUR)", relation: "in_sync", right: "FX spread (-€62.20)", tone: "warn" },
			],
			pending: null,
			verdict,
			technical: null,
		},
	}

	return { entries, order: [liveCaseId, gateCaseId, verdictCaseId] }
}

export function LiveRunPreview() {
	const [data, setData] = useState<PreviewData | null>(null)
	const [activeCaseId, setActiveCaseId] = useState("CSV-0006")
	const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({})
	const [runPending, setRunPending] = useState(false)

	useEffect(() => {
		setData(buildScenarios())
	}, [])

	const entry = useMemo(() => data?.entries[activeCaseId] ?? null, [data, activeCaseId])

	const resolveBreakpoint = async (caseId: string, decision: "approve" | "reject" | "stop") => {
		setData((previous) => {
			if (!previous) return previous
			const current = previous.entries[caseId]
			if (!current?.pending) return previous
			return {
				...previous,
				entries: {
					...previous.entries,
					[caseId]: {
						...current,
						pending: null,
						phase: decision === "approve" ? "VERDICT FINALIZATION" : decision === "stop" ? "OPERATOR STOPPED RUN" : "OPERATOR OVERRIDE",
					},
				},
			}
		})
	}

	const runCase = (caseId: string) => {
		setRunPending(true)
		window.setTimeout(() => setRunPending(false), 1_400)
		setActiveCaseId(caseId)
	}

	if (!data) {
		return (
			<div className="console-shell min-h-screen p-4">
				<div className="mx-auto max-w-[1240px] space-y-3">
					<div className="console-panel h-16 animate-pulse rounded-xl" />
					<div className="console-panel h-64 animate-pulse rounded-xl" />
					<div className="console-panel h-40 animate-pulse rounded-xl" />
				</div>
			</div>
		)
	}

	return (
		<div className="console-shell min-h-screen p-3 md:p-5">
			<header className="mx-auto mb-3 flex max-w-[1240px] flex-wrap items-end justify-between gap-2">
				<div>
					<div className="console-label">Design preview · sample data</div>
					<h1 className="mt-1 text-xl font-semibold tracking-tight text-[var(--console-ink)]">Live run console</h1>
					<p className="mt-1 max-w-[78ch] text-[11px] leading-relaxed text-[var(--console-muted)]">
						Institutional mission control for the lead auditor and four financial specialists. Switch cases in the queue to
						preview a live run, a human authorization gate, and a finalized verdict.
					</p>
				</div>
				<Link
					href="/"
					className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--console-line-strong)] bg-[var(--console-panel-2)] px-3 text-[10.5px] font-semibold text-[var(--console-ink)] transition-colors hover:border-[var(--console-accent-line)] hover:text-[var(--console-accent)]"
				>
					Back to workspace
				</Link>
			</header>
			<div className="mx-auto max-w-[1240px]">
				<LiveRunConsole
					entry={entry}
					cases={data.entries}
					caseOrder={data.order}
					activeCaseId={activeCaseId}
					onSelectCase={setActiveCaseId}
					sseConnected
					expandedTools={expandedTools}
					onExpandedToolsChange={setExpandedTools}
					onResolveBreakpoint={resolveBreakpoint}
					reviewActionError={null}
					onOpenInspector={() => undefined}
					onOpenDispute={() => undefined}
					onUploadRequest={() => undefined}
					onConfigureProvider={() => undefined}
					onRunCase={runCase}
					runPending={runPending}
					runError={null}
					providerReady
					providerLabel="NVIDIA NIM · nvidia/nemotron-3.5-super-vl-120b-a12b"
					queueStats={{ waiting: 1, active: 1, done: 12, failed: 0 }}
				/>
			</div>
			<p className="mx-auto mt-3 max-w-[1240px] text-[9.5px] text-[var(--console-faint)]">
				Synthetic demonstration data only. No real payment instructions or personal data are shown.
			</p>
		</div>
	)
}
