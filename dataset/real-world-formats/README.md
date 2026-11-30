# Real-World-Format Demo Fixtures

These files are **synthetic parser-demo fixtures**, not genuine bank or provider exports. Names, account identifiers, transaction IDs, and amounts are fictional. The examples follow common message shapes; the Wise CSV also includes explicit app-mapping columns so the current CSV importer can read payout amounts and fees.

## `wise-payouts-fx-spread.csv`

The first 13 columns model a legacy Wise Business balance export. The appended columns (`platform_name` through `mid_market_rate`) are demo adapter fields for CorridorAudit's CSV importer; they are not claimed to be part of Wise's original export. Each row represents one FX payout. `Amount` is the debit in the source-currency balance, while `settled_amount` is the beneficiary's net amount in the target currency. `Total fees` and `platform_fee` state the same fee in the provider-style and app-mapping columns.

The running balances are currency-specific examples: USD 152,000.00 less USD 24,500.00 principal and USD 245.00 fee leaves USD 127,255.00; GBP 100,000.00 less GBP 15,000.00 principal and GBP 75.00 fee leaves GBP 84,925.00. The recipient amounts are illustrative: USD 24,500.00 at 0.9234 less the converted fee yields EUR 22,397.07; GBP 15,000.00 at an applied rate of 1.1892 less a EUR 89.69 fee (GBP 75.00 at the 1.1958 reference rate) yields EUR 17,748.31.

## `swift-mt103-eur-our-violation.txt`

This file contains six synthetic MT103 message blocks using FIN block and tag notation. The first is an OUR-fee violation: EUR 85,000.00 at 1.0397 converts to USD 88,374.50; USD 28.75 in receiver charges leaves USD 88,345.75. Messages four and five are deliberate same-value payments with the same invoice reference, for duplicate-detection demonstrations. The other messages show SHA FX payouts and a PayPal-style settlement.

Amounts in `:32A:` and `:33B:` use the SWIFT comma decimal separator. A nonzero `:71G:` charge is the receiver-side amount shown by the message; its interpretation depends on `:71A:`. In particular, a receiver charge conflicts with `OUR`.

## `iso20022-camt053-statement.xml`

The XML uses the camt.053.001.08 namespace. It is well-formed example XML, not a claim of full bank-XSD certification. The account is EUR-denominated; each booked entry amount is therefore expressed in EUR. The two USD 25,000.00 receipts each post EUR 23,000.00 at an illustrative 0.92 rate, the Stripe receipt is EUR 125,430.00, and the Wise receipt is EUR 22,397.07. Opening EUR 125,000.00 plus the four credits equals closing EUR 318,827.07.

## App parsing notes

The current parsers extract selected fields from CSV, MT103, and CAMT XML; they do not perform complete provider-schema or bank-XSD validation. Unit tests use inline fixtures in `tests/mt103-parser.test.ts`; these files are separate manual demo inputs. Uploading any one source file supplies payment evidence only, so the app will still mark it incomplete until independent invoice or contract evidence is provided.