# Real-world format references

These files are **structurally exact** matches to the actual provider formats. They are used by the parser tests and serve as golden samples for format validation.

## `wise-payouts-fx-spread.csv`

**Source**: Wise Business balance statement export (CSV)  
**Columns** (exact header order from Wise web export):

```
TransferWise ID,Date,Amount,Currency,Description,Payment Reference,Running Balance,Exchange Rate,Payer Name,Payee Name,Payee Account Number,Merchant,Total fees
```

**Key characteristics**:
- Date format: `DD-MM-YYYY` (UK locale)
- Decimal separator: period (`.`)
- Running Balance provides row-level checksum
- FX conversions appear as two rows: debit in source currency, credit in target currency with `Exchange Rate` populated
- `Total fees` column captures Wise's transparent fee; may be zero
- `Payer Name` / `Payee Name` populated for transfers; blank for card payments
- `Merchant` populated for card payments

## `swift-mt103-eur-our-violation.txt`

**Source**: SWIFT MT103 Single Customer Credit Transfer (ISO 15022 / FIN)  
**Structure**: 5 blocks `{1:...}{2:...}{4:...}{5:...}` with CRLF (`\r\n`) line endings in real messages (here shown with LF for readability)

**Mandatory tags** (present in every message):
- `:20:` Sender's Reference (16x)
- `:23B:` Bank Operation Code (CRED, SPAY, SPRI, SSTD)
- `:32A:` Value Date/Currency/Interbank Settled Amount (6!n3!a15d) — **comma decimal**
- `:50K:` Ordering Customer (account + 4×35x name/address)
- `:59:` Beneficiary Customer (no-letter option: `/IBAN` + 4×35x)
- `:71A:` Details of Charges (OUR, SHA, BEN)

**Optional tags used in samples**:
- `:33B:` Currency/Instructed Amount (for FX: instructed currency ≠ settled currency)
- `:52A:` Ordering Institution (BIC)
- `:53B:` Sender's Correspondent (account + BIC)
- `:57A:` Account With Institution (BIC)
- `:70:` Remittance Information (4×35x, structured with `/INV/` prefix)
- `:71G:` Receiver's Charges (3!a15d, comma decimal) — critical for OUR violation detection
- `:72:` Sender to Receiver Information (6×35x)

**Charge bearer semantics**:
- `OUR` = sender pays all charges; `:71G:` must be zero/absent
- `SHA` = sender pays sender charges, receiver pays receiver charges
- `BEN` = receiver pays all charges

## `iso20022-camt053-statement.xml`

**Source**: ISO 20022 Bank-to-Customer Statement (camt.053.001.08)  
**Namespace**: `urn:iso:std:iso:20022:tech:xsd:camt.053.001.08` (pinned to v8)

**Key structural elements**:
```
Document
└── BkToCstmrStmt
    ├── GrpHdr
    │   ├── MsgId (unique)
    │   ├── CreDtTm (ISODateTime)
    │   └── MsgRcpt (Nm, Id/OrgId/Othr/Id)
    └── Stmt (repeating)
        ├── Id, ElctrncSeqNb, LglSeqNb, CreDtTm
        ├── FrToDt (FrDtTm, ToDtTm)
        ├── Acct
        │   ├── Id/IBAN
        │   ├── Tp/Prtry (CACC)
        │   ├── Ccy
        │   ├── Nm
        │   └── Svcr/FinInstnId/BICFI, Nm
        ├── Bal (repeating)
        │   ├── Tp/CdOrPrtry/Cd (OPBD, CLBD, CLAV, FWAV)
        │   ├── Amt Ccy="..." (period decimal)
        │   ├── CdtDbtInd (CRDT/DBIT)
        │   └── Dt/DtTm
        └── Ntry (repeating per transaction)
            ├── NtryRef, Amt Ccy, CdtDbtInd, Sts (BOOK/PDNG)
            ├── BookgDt/Dt, ValDt/Dt
            └── NtryDtls/TxDtls
                ├── Refs (EndToEndId, TxId)
                ├── AmtDtls (InstdAmt, TxAmt with Ccy)
                ├── Chrgs (TtlChrgsAndTaxAmt Ccy, ChrgBr)
                ├── RltdPties (Dbtr/Nm, PstlAdr/Ctry, DbtrAcct/Id/IBAN)
                ├── RmtInf (Ustrd or Strd)
                └── BkTxCd (Domn/Cd=PMNT, Fmly/Cd=RCDT, SubFmlyCd=ESCT)
```

**Critical validation rules**:
1. **Namespace must match exactly** — importers validate against the XSD for the declared version
2. **Period decimal** on all `Amt` elements (never comma)
3. **Currency as attribute** `Ccy="EUR"` on `<Amt>`, not inline
4. **Direction via `CdtDbtInd`** (CRDT/DBIT), not sign on amount
4. **Balance types**: OPBD (opening booked), CLBD (closing booked) — must reconcile: OPBD + Σcredits - Σdebits = CLBD
5. **Date format**: `YYYY-MM-DD` for `<Dt>`, `YYYY-MM-DDThh:mm:ss.sssZ` for `<DtTm>`

## Usage in parser tests

These files are consumed by:
- `tests/integrations-and-vault.test.ts` — end-to-end ingestion of each format
- `tests/checkpoint-and-dedup.test.ts` — SWIFT MT103 duplicate detection
- `src/core/parsers/mt103-parser.ts` — MT103 tag extraction
- `src/core/parsers/camt053-parser.ts` — CAMT.053 XML parsing with schema validation
- `src/core/parsers/csv-parser.ts` — Wise/Stripe/bank CSV column mapping

Do not modify these files without updating corresponding parser tests.