# System Question 01: Why Integer Minor Units + IBAN Mod-97 Prevent Float Drift

**Primary Source:** [`src/core/money.ts`](../../src/core/money.ts)  
**Question:** *"Why store money in integer minor units instead of regular floating-point numbers or letting the LLM compute fees and FX spreads, and how are currencies like `JPY` or `KWD` and European comma formats handled?"*

---

## 1. Direct System Answer

1. **LLMs are probabilistic predictors, not calculators, and IEEE-754 binary floats cannot represent base-10 money cleanly** (`0.1 + 0.2 === 0.30000000000000004`). Across invoices, correspondent fees, taxes, and wires, even 1-cent rounding drift breaks Cent Conservation.
2. **All stored and calculated amounts in CorridorAudit convert at ingress into integer minor units** (`cents`, `yen`, `fils`) using currency-specific exponents (`MINOR_UNIT_EXPONENTS`), making additions, subtractions, and fee residuals exact integer math.
3. **Identifier validation (`IBAN` & `BIC`) is also deterministic** (`validateIbanMod97` computes ISO 13616 Mod-97 digit-by-digit without overflowing 53-bit JavaScript integers), so specialist agents never guess checksum validity.

---

## 2. How `src/core/money.ts` Works Step by Step

### A. Currency-Aware Minor Unit Exponents (`getMinorDigits`)
Most currencies use 2 decimal places (`USD`, `EUR`, `GBP`), while others do not:
- **0 decimals:** `JPY`, `KRW`, `VND` (`MINOR_UNIT_EXPONENTS`)
- **3 decimals:** `BHD`, `KWD`, `OMR`, `JOD`, `TND`
- **Default:** `2` decimals (`getMinorDigits`)

So `€3,500.00` becomes `350000` (2 decimals), `¥3500` becomes `3500` (0 decimals), and `1.500 KWD` becomes `1500` (3 decimals).

### B. Parsing SWIFT & English Strings (`parseDecimalStringToMinor`)
Bank exports and SWIFT MT103 fields use mixed formats:
- SWIFT MT103 `:32A:` writes `"5190,00"` (comma decimal).
- English CSVs write `"5,190.00"` (comma thousands separator + dot decimal).

`parseDecimalStringToMinor(raw, currency)`:
1. Strips non-numeric formatting except `.`, `,`, and `-`.
2. If both `,` and `.` appear, whichever appears **last** acts as the decimal separator (`"5.190,00"` strips `.` and converts `,` → `.`; `"5,190.00"` strips `,`).
3. If only `,` appears and there are `<= 3` digits after it, `,` is treated as a decimal point (`"5190,00"` → `"5190.00"`); otherwise `,` is stripped as a thousands separator.
4. Calls `toMinorUnits(num, currency)` → `Math.round(majorAmount * 10 ** digits)`.

### C. Cross-Currency Conversion Without Exponent Bugs (`convertMinorUnits`)
When converting `fromCurrency` to `toCurrency` (for example, `JPY` 0-decimal to `USD` 2-decimal, or `USD` 2-decimal to `KWD` 3-decimal):
```ts
const scale = 10 ** (toDigits - fromDigits)
return Math.round(amountMinor * scale * rate)
```
Why `10 ** (toDigits - fromDigits)` matters:
- `100` USD cents = `$1.00`, while `100` JPY yen = `¥100`.
- Multiplying raw minor units directly by an FX rate without adjusting for `toDigits - fromDigits` would cause `10x` or `100x` scaling errors on `USD ↔ JPY` and `USD ↔ KWD`.
- Short-circuits when `fromUpper === toUpper` by returning `amountMinor` untouched (zero rounding error on same-currency corridors).

### D. Separating FX Spread from Short-Pay (`computeFxSpread`) & Cent Conservation (`computeCentProofVarianceMinor`)
The exact reconciliation identity in `src/core/money.ts` is:
```ts
midMarketExpectedMinor
- fxSpreadLossMinor
- deductedFeesMinor
- withholdingTaxMinor
- netSettledMinor
= unexplainedVarianceMinor
```
- **Same-currency (`fromUpper === toUpper`):** `fxSpreadLossMinor` and `fxSpreadBps` are `0` (`midMarketExpectedMinor = instructedGrossMinor`).
- **Cross-currency with known bank rate (`bankAppliedRate`, e.g., MT103 `:36:`):** `fxSpreadLossMinor` is computed directly between `midMarketExpectedMinor` and `instructed * bankAppliedRate`, so any *additional* missing payout remains visible in `unexplainedVarianceMinor` rather than being masked inside FX spread.
- **Withholding tax (`computeTaxWithholding`):** `Math.round((grossMinor * withholdingTaxRateBps) / 10000)` calculates tax in basis points (`1 bps = 0.01%`), avoiding `%` float drift.

### E. Streaming Digit-by-Digit IBAN Mod-97 (`validateIbanMod97`)
An IBAN can be up to 34 characters, expanding beyond 36 decimal digits once letters (`A=10` ... `Z=35`) are substituted. Because JavaScript `Number.MAX_SAFE_INTEGER` holds ~16 digits (`9,007,199,254,740,991`), calling `Number(ibanDigits) % 97` silently corrupts precision.

Instead, `validateIbanMod97`:
1. Validates regex structure (`^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$`).
2. Moves the first 4 characters (`country + check digits`) to the end (`iban.slice(4) + iban.slice(0, 4)`).
3. Replaces `A–Z` with `10–35` (`ch.charCodeAt(0) - 55`).
4. Runs incremental modulo reduction character by character:
   ```ts
   let remainder = 0
   for (let i = 0; i < digits.length; i++) {
     remainder = (remainder * 10 + Number(digits[i])) % 97
   }
   ```
   Every intermediate `remainder * 10 + digit` stays `< 980`, well inside safe integer precision. A valid ISO 13616 IBAN ends with `remainder === 1`.

---

## 3. Architectural Limits & Trade-Offs

- **FX/Tax rounding boundary:** `amountMinor` storage, sums, and residuals are exact integer math, while `convertMinorUnits` and `computeTaxWithholding` use JS `number` multiplication followed by `Math.round`. Arbitrary-precision regulatory ledgers would replace those two steps with `BigInt` scaled rationals or `decimal.js` (`HALF_EVEN`).
- **Currency exponent table:** `MINOR_UNIT_EXPONENTS` handles common 0- and 3-decimal currencies explicitly and defaults others to `2` rather than embedding the full ISO 4217 dataset.

---

## 4. Technical Follow-Ups

- **Q:** *"How is agent execution separated from financial arithmetic?"*  
  **A:** Agents decide *which* specialist checks to invoke, parse context across documents, attach `SourceRef[]` citations, and explain results — they never calculate amounts or checksums in tokens.
- **Q:** *"How does the system avoid confusing FX spread loss with a missing wire principal?"*  
  **A:** When `bankAppliedRate` is supplied, `computeFxSpread` measures FX loss strictly from `midMarketRate - bankAppliedRate`, isolating any additional shortfall in `unexplainedVarianceMinor`.
