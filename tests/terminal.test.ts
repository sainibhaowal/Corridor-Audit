import assert from "node:assert/strict"
import { rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { resolve } from "node:path"
import test from "node:test"

const TEST_DB_PATH = resolve(tmpdir(), `corridor-terminal-${process.pid}-${Date.now()}.db`)
process.env.CORRIDOR_DB_PATH = TEST_DB_PATH

import { POST as terminalRoute } from "../src/app/api/terminal/route"
import { DEFAULT_WORKSPACE_ID, getCorridorDb } from "../src/core/db/database"
import type { AuditVerdict, SettlementCase } from "../src/core/types"
import { initCorridorOrchestrator } from "../src/runtime/orchestrator"

function runTerminal(command: string) {
	return terminalRoute(
		new Request("http://127.0.0.1/api/terminal", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ command }),
		}),
	)
}

test("Terminal API supports help, status, health, SQLite-backed cases/inspect, gate, and run validation", async () => {
	const db = getCorridorDb()
	const sampleCase: SettlementCase = {
		caseId: "TERM-TEST-001",
		title: "Terminal SQLite fallback test case",
		channelLabel: "Unit test fixture",
		settlementEvidence: "observed",
		createdAt: new Date().toISOString(),
		invoice: {
			invoiceId: "INV-TERM-001",
			vendorOrClient: "Test Vendor",
			issueDate: "2026-11-01",
			dueDate: "2026-11-20",
			expectedAmount: { amountMinor: 100_000, currency: "EUR" },
			expectedSettlementCurrency: "EUR",
			contractedChargeBearer: "OUR",
			sourceRefs: [{ sourceType: "invoice", recordId: "INV-TERM-001", field: "total", rawExcerpt: "EUR 1,000.00 OUR" }],
		},
		wire: {
			wireId: "WIRE-TERM-001",
			format: "bank_csv",
			valueDate: "2026-11-20",
			instructedAmount: { amountMinor: 100_000, currency: "EUR" },
			settledAmount: { amountMinor: 99_000, currency: "EUR" },
			chargeBearer: "SHA",
			senderCharges: [],
			receiverCharges: [{ amountMinor: 1_000, currency: "EUR" }],
			sourceRefs: [{ sourceType: "bank_csv", recordId: "WIRE-TERM-001", field: "entry", rawExcerpt: "Net EUR 990.00" }],
		},
	}

	const sampleVerdict: AuditVerdict = {
		caseId: "TERM-TEST-001",
		invoiceId: "INV-TERM-001",
		wireId: "WIRE-TERM-001",
		provenance: {
			appVersion: "0.2.0",
			sourceRevision: "test",
			workingTree: "clean",
			auditRulesVersion: "1.0.0",
		},
		status: "RECOVERABLE_FEE_VIOLATION",
		plainEnglishSummary: "OUR fee discrepancy of EUR 10.00 detected.",
		numbers: {
			invoicedMinor: 100_000,
			invoicedCurrency: "EUR",
			midMarketEquivalentMinor: 100_000,
			settledMinor: 99_000,
			settledCurrency: "EUR",
			fxSpreadLossMinor: 0,
			fxSpreadBps: 0,
			liftingAndRepairFeesMinor: 1_000,
			platformFeeMinor: 0,
			withholdingTaxMinor: 0,
			recoverableFeeMinor: 1_000,
			unexplainedVarianceMinor: 0,
		},
		replay: {
			actualNetMinor: 99_000,
			optimalTransparentNetMinor: 100_000,
			totalLeakMinor: 1_000,
			totalLeakBps: 100,
		},
		sourceRefs: sampleCase.wire.sourceRefs ?? [],
		disclaimer: "Synthetic/public data demonstration only. Not financial or legal advice.",
		completedAt: new Date().toISOString(),
	}

	db.saveCase(sampleCase, DEFAULT_WORKSPACE_ID)
	db.saveAuditVerdict(sampleVerdict, DEFAULT_WORKSPACE_ID)

	// Clear in-memory map to verify SQLite fallback works across restarts
	const { state } = initCorridorOrchestrator()
	state.casesById.delete("TERM-TEST-001")
	state.auditByCaseId.delete("TERM-TEST-001")

	const helpRes = await runTerminal("help")
	const helpJson = (await helpRes.json()) as { ok: boolean; output: string[] }
	assert.equal(helpRes.status, 200)
	assert.ok(helpJson.output.some((l) => l.includes("run <caseId>")))
	assert.ok(helpJson.output.some((l) => l.includes("health")))
	assert.ok(helpJson.output.some((l) => l.includes("help [command]")))

	const helpInspectRes = await runTerminal("help inspect")
	const helpInspectJson = (await helpInspectRes.json()) as { ok: boolean; output: string[] }
	assert.equal(helpInspectRes.status, 200)
	assert.ok(helpInspectJson.output.some((l) => l.includes("Usage: inspect <caseId>")))

	const casesRes = await runTerminal("cases")
	const casesJson = (await casesRes.json()) as { ok: boolean; output: string[] }
	assert.equal(casesRes.status, 200)
	assert.ok(casesJson.output.some((l) => l.includes("TERM-TEST-001") && l.includes("RECOVERABLE_FEE_VIOLATION")))

	const inspectRes = await runTerminal("inspect term-test-001")
	const inspectJson = (await inspectRes.json()) as { ok: boolean; output: string[]; verdict?: AuditVerdict }
	assert.equal(inspectRes.status, 200)
	assert.equal(inspectJson.verdict?.caseId, "TERM-TEST-001")
	assert.ok(inspectJson.output.some((l) => l.includes("OUR fee discrepancy")))

	const healthRes = await runTerminal("health")
	const healthJson = (await healthRes.json()) as { ok: boolean; output: string[] }
	assert.equal(healthRes.status, 200)
	assert.ok(healthJson.output.some((l) => l.includes("SQLite store: OK")))
	assert.ok(healthJson.output.some((l) => l.includes("ECB FX Benchmark")))

	const gateRes = await runTerminal("gate step")
	const gateJson = (await gateRes.json()) as { ok: boolean; breakpointMode?: string }
	assert.equal(gateRes.status, 200)
	assert.equal(gateJson.breakpointMode, "step_tool")

	const runMissing = await runTerminal("run MISSING-999")
	assert.ok(runMissing.status === 404 || runMissing.status === 409)

	const badRes = await runTerminal("foobar")
	assert.equal(badRes.status, 400)

	try {
		db.close()
		rmSync(TEST_DB_PATH, { force: true })
	} catch {
		// ignore cleanup errors on Windows
	}
})
