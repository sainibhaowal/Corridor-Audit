# Synthetic provider-source demos

These files are **synthetic teaching data**. Provider names and familiar field layouts make the examples resemble common accounting and payment exports; they are not downloaded or certified provider statements. Amounts, dates, parties, and references are invented. The files are independent source samples, not a single real customer ledger.

The upload area ingests one file at a time. A statement or invoice register uploaded alone has no matching evidence from another file, so an `EVIDENCE INCOMPLETE` result is expected. The app does not automatically join these separate uploads by invoice ID or payout reference. Use the paired JSON examples in `../upload-one-at-a-time` for a complete invoice-to-payment audit in one record. Avoid uploading both forms of the same example unless duplicate demo cases are wanted.

## Files

| File | Sample layout | Purpose and amount conventions |
| --- | --- | --- |
| `bank-statement.csv` | Generic bank wire statement | Includes explicit `account_direction`, instructed and settled amounts, currencies, fee, charge bearer, and remittance. A few rows intentionally show duplicate payments or fees. |
| `camt053-sample.xml` | ISO 20022 CAMT.053.001.08 | EUR account statement with two duplicate USD 25,000 instructions booked as EUR credits, a Stripe payout credit, and a Wise transfer debit. Opening and closing balances reconcile to EUR 273,268.00. |
| `invoice-register.csv` | Generic accounts-payable register | Monetary values are major currency units with two decimals (for example `24500.00` USD). The repeated invoice ID rows are intentional duplicate-detection examples; the duplicate is labeled in `notes`. |
| `payoneer-transactions.csv` | Provider-style transaction ledger | USD amounts are signed and the running balance starts from an illustrative USD 5,000 opening balance before the first listed row. Each receipt, platform fee, and withholding entry is separate. |
| `paypal-activity.csv` | Activity export with gross, fee, net, and balance | Amounts use major units. Each payment's `Net` equals `Gross + Fee`; the EUR payout debit clears the sample EUR balance. |
| `stripe-payouts.csv` | Payout export | `amount` is in integer minor units, as in Stripe API-style amounts: EUR 12,466,507 means EUR 124,665.07. |
| `stripe-payout-reconciliation.csv` | Balance-transaction reconciliation | `gross`, `fee`, and `net` use integer minor units. Every row satisfies `gross + fee = net`, and each payout row offsets the component transactions for that payout. |
| `swift-mt103-sample.txt` | Six FIN-style MT103 message examples | Includes the original currency and amount in `:33B:` and settlement amount/currency in `:32A:`. References cover an OUR-fee breach, FX payments, a PayPal-style net payout, and repeated payments. |
| `upwork-transactions.csv` | Freelance marketplace ledger | Signed major-unit transactions; fee rows are separate negative entries. |
| `wise-transfers.csv` | Multi-currency transfer ledger | Signed major-unit movements with a separate target-currency conversion credit. Running balances reconcile by currency from illustrative openings: USD 100,000, EUR 50,000, GBP 25,000. |

## Notes for demos

- The repeated `INV-2026-00987` payment references and invoice-register duplicates are deliberate duplicate-detection examples, not accidental extra rows.
- Stripe payout reconciliation is in cents, while invoice, bank, Payoneer, PayPal, Upwork, and Wise examples use decimal major units. Do not compare their raw numeric strings without converting units.
- The CAMT statement's balance check is `125000.00 + 23000.00 + 124665.07 + 23000.00 - 22397.07 = 273268.00 EUR`.
- Independent uploads remain independent evidence. These files are useful for format and ingestion demonstrations, not proof that the app performs cross-file reconciliation or that a third-party provider accepts them as an official export.