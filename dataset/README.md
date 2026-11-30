# CorridorAudit demo dataset

This folder contains **22 synthetic, app-ready settlement fixtures**: 17 `case-*` files and 5 `demo-*` files. Nineteen include invoice and settlement evidence; three intentionally omit settlement evidence. All names, invoice and transaction references, amounts, account aliases, rates, and evidence excerpts are **synthetic but structurally faithful** to real provider formats (Wise, Stripe, SWIFT MT103, ISO 20022 CAMT.053, PayPal, Upwork, Payoneer, bank CSV). They are **not records from real people, businesses, banks, or providers**.

## Quick Start (Hackathon Ready)

```bash
# Clone & run (no npm account needed)
git clone https://github.com/sainibhaowal/Corridor-Audit.git
cd Corridor-Audit
npm ci
npm run dev
# Open http://127.0.0.1:1254 → drag one JSON fixture from dataset/upload-one-at-a-time
```

## Upload individual cases (recommended)

1. Start CorridorAudit and open **Data Sources**.
2. Open the `dataset/upload-one-at-a-time` folder.
3. Drag one JSON file into the upload area.
4. After it is processed, upload the next file and inspect its agent trace, verdict, and source references.
5. The **Live Agent Stream** will show the Lead Auditor + 4 specialists working in real time.

Each complete JSON fixture pairs an invoice with separately identified settlement evidence (bank statement, provider payout, SWIFT MT103, etc.). The three files marked incomplete intentionally have no settlement record. Source references identify record types and include synthetic excerpts.

| Files | Scenarios and intended signals |
| --- | --- |
| `case-2026-001-*` | Enterprise SaaS FX payout; Wise SHA fee |
| `case-2026-002-*` | SWIFT OUR fee violation; manufacturing supplier FX transfer |
| `case-2026-003-*` | Duplicate transfer; Upwork freelancer FX payout |
| `case-2026-004-*` | Wise FX spread; Stripe payout reconciliation |
| `case-2026-005-*` | PayPal payout; intentionally incomplete invoice |
| `case-2026-006-*` | Payoneer freelancer payout; PayPal payout |
| `case-2026-007-*` | Duplicate wire; Upwork payout after service fee |
| `case-2026-008-*` | GBP/EUR FX spread; Stripe payout reconciliation |
| `case-2026-009-evidence-incomplete.json` | Intentionally incomplete invoice with no settlement |
| `demo-2026-001` through `demo-2026-004` | Complete fee, duplicate, and illustrative FX examples |
| `demo-2026-005-*` | Intentionally incomplete invoice with no payment evidence |

**Rates and excerpts are illustrative.** Live ECB benchmark results will vary with the configured FX service. Flags are review signals, not proof of bank error, fraud, or recoverable funds.

## Batch upload (optional)

The root-level `corridor-audit-demo-cases.json` contains all eight cases in one array. Use either the individual files or the batch file, not both, unless you intentionally want duplicate demo cases.

## Separate raw-source examples

The `provider-source-files/` subfolder has individually uploadable files in formats accepted by the Data Sources upload area:

| File | Format | Source | Records |
| --- | --- | --- | --- |
| `wise-transfers.csv` | CSV (Wise balance statement) | Wise | 21 transfers incl. fees & FX conversions |
| `stripe-payouts.csv` | CSV (Stripe payouts export) | Stripe | 10 payouts |
| `stripe-payout-reconciliation.csv` | CSV (Stripe payout reconciliation) | Stripe | 30 itemized balance transactions |
| `invoice-register.csv` | CSV (invoice master data) | Accounting | 18 invoices |
| `bank-statement.csv` | CSV (bank statement) | Deutsche Bank | 15 statement entries |
| `swift-mt103-sample.txt` | SWIFT MT103 (FIN format) | SWIFT | 9 messages |
| `camt053-sample.xml` | ISO 20022 CAMT.053 v8 | Deutsche Bank | 1 statement, 6 entries |
| `paypal-activity.csv` | CSV (PayPal Activity Download) | PayPal | 20 transactions |
| `upwork-transactions.csv` | CSV (Upwork Transaction History) | Upwork | 22 rows (earnings + fees) |
| `payoneer-transactions.csv` | CSV (Payoneer transaction export) | Payoneer | 18 rows |

Upload one file at a time to demonstrate CSV, SWIFT MT103, and ISO 20022 ingestion. These contain **source-only records**, so uploading them produces separate source cases and does not guarantee matching across files. Use the paired JSON cases in `upload-one-at-a-time/` when you want a complete invoice-to-payment audit in one upload.

## Real-world format references

The `real-world-formats/` subfolder contains format-accurate examples used by the parser tests:

| File | Standard | Notes |
| --- | --- | --- |
| `wise-payouts-fx-spread.csv` | Wise balance statement CSV | Matches actual Wise export columns (TransferWise ID, Date, Amount, Currency, Description, Payment Reference, Running Balance, Exchange Rate, Payer Name, Payee Name, Payee Account Number, Merchant, Total fees) |
| `swift-mt103-eur-our-violation.txt` | SWIFT MT103 (ISO 15022) | Proper FIN blocks {1:...}{2:...}{4:...}{5:...}, mandatory tags 20, 23B, 32A, 33B, 50K, 59, 71A, 71G |
| `iso20022-camt053-statement.xml` | ISO 20022 CAMT.053.001.08 | Namespace `urn:iso:std:iso:20022:tech:xsd:camt.053.001.08`, OPBD/CLBD balances, CRDT/DBIT, structured references |

## Quick verification checklist

After uploading a case, open the **Live Agent Stream** and verify:

1. **Case Rail** (top) shows the case with correct status chip
2. **Command Deck** shows KPIs: Invoiced, Settled, FX Spread, Exposure
3. **Phase Rail** progresses: INGEST → PLAN → SPECIALISTS → CROSS-CHECK → VERDICT
4. **Agent Fleet** shows Lead Auditor + 4 specialists (Terms, FX, Wire, Anomaly) with live status
5. **Stream Panel** shows filterable timeline with expandable tool payloads (Input/Output tabs)
6. **Human Gate** appears for OUR violations, duplicate flags, or large FX spreads
7. **Verdict Panel** shows plain-English summary + money grid + dispute notice download

---

*Generated for CorridorAudit v0.2.0 · Next.js · Mozaik 6.0*
