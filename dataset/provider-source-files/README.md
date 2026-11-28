# Individual raw source examples

These are separate synthetic files in formats accepted by the Data Sources upload area. Upload one file at a time to demonstrate CSV, SWIFT MT103, and ISO 20022 ingestion.

Each raw file contains only the records for that source. The current app does not reliably join a separately uploaded invoice CSV to a later payout or statement file. Those uploads can therefore create separate cases with incomplete settlement evidence.

For a complete invoice-to-payment audit in one upload, use the individual paired JSON cases in `../upload-one-at-a-time` instead. Do not upload both these raw examples and the paired JSON for the same transaction unless duplicate demo records are intended.

## File inventory

| File | Format | Real provider | Columns / Structure |
| --- | --- | --- | --- |
| `wise-transfers.csv` | CSV | Wise (balance statement export) | TransferWise ID, Date, Amount, Currency, Description, Payment Reference, Running Balance, Exchange Rate, Payer Name, Payee Name, Payee Account Number, Merchant, Total fees |
| `stripe-payouts.csv` | CSV | Stripe (Payouts → Export) | id, amount, arrival_date, created, status, currency, type, description, destination, automatic_payout_id |
| `stripe-payout-reconciliation.csv` | CSV | Stripe (Payout Reconciliation Report) | payout_id, payout_date, balance_transaction_id, reporting_category, type, currency, gross, fee, net, automatic_payout_id, description |
| `invoice-register.csv` | CSV | Accounting system export | invoice_id, vendor, issue_date, due_date, amount, currency, settlement_currency, charge_bearer, reference, vat_number, vat_rate, line_items_total, notes |
| `bank-statement.csv` | CSV | Deutsche Bank (MT940/CSV) | wire_id, transaction_ref, date, instructed_amount, instructed_currency, settled_amount, settled_currency, charge_bearer, receiver_fee, fee_currency, remittance_info, sender |
| `swift-mt103-sample.txt` | SWIFT MT103 (FIN) | SWIFT network | Blocks {1:}{2:}{4:}{5:}; Tags 20, 23B, 32A, 33B, 50K, 52A, 53B, 57A, 59, 70, 71A, 71G, 72 |
| `camt053-sample.xml` | ISO 20022 CAMT.053 v8 | Deutsche Bank | Namespace `urn:iso:std:iso:20022:tech:xsd:camt.053.001.08`; GrpHdr, Stmt, Acct/IBAN, Bal (OPBD/CLBD), Ntry with AmtDtls, Chrgs, RltdPties, RmtInf, BkTxCd |
| `paypal-activity.csv` | CSV | PayPal (Activity Download) | Date, Time, Time Zone, Name, Type, Status, Currency, Gross, Fee, Net, From/To Email, Transaction ID, Reference Txn ID, Receipt ID, Balance, Subject, Note, Address Status, Item Title, Item Quantity, Item Price, Shipping Address, Payment Source, Card Type, Balance Impact |
| `upwork-transactions.csv` | CSV | Upwork (Transaction History) | Date, Description, Amount, Type, Reference ID, Client/Team, Contract Title |
| `payoneer-transactions.csv` | CSV | Payoneer (transaction export) | Date, Description, Amount, Currency, Balance, Transaction ID, Status, Partner, Reference |

## Format notes

- **Wise CSV**: Date format DD-MM-YYYY (UK), amounts with period decimal, Running Balance for checksum, FX conversions show as two legs (debit source + credit target)
- **Stripe Payouts**: Amount is net after fees; use Reconciliation Report for gross/fee/net breakdown per component
- **SWIFT MT103**: FIN format with 5 blocks; comma decimal in 32A/33B/71G; 50K/59 with slash-prefixed account + 4×35x name/address
- **CAMT.053**: XML with period decimal, Ccy attribute on Amt, CRDT/DBIT indicators, structured RmtInf with EndToEndId
- **PayPal CSV**: DD/MM/YYYY date, comma decimal (EU), 87 selectable columns, 50k row limit per file
- **Upwork CSV**: 1,000 transaction limit per export; earnings rows positive, fees/withdrawals negative

## Quick test

1. Upload `wise-transfers.csv` → creates 21 source cases
2. Upload `invoice-register.csv` → creates 18 source cases
3. Upload `swift-mt103-sample.txt` → creates 9 source cases
4. Upload a paired JSON from `../upload-one-at-a-time/` → creates 1 complete case with full audit trace