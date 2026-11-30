# Question 01: Why Integer Minor Units + IBAN Mod-97 Prevent Float Drift

**Primary Source:** [`src/core/money.ts`](../../src/core/money.ts)  
**Typical Interview Question:** *"Why did you store money in integer minor units instead of regular floating-point numbers or letting the LLM compute fees and FX spreads? And how do you handle currencies like `JPY` or `KWD`, or European comma formats?"*

---

## 1. The Short Direct Answer (Say This First)

1. **LLMs are bad calculators, and IEEE-754 binary floats cannot represent base-10 money cleanly** (famously `0.1 + 0.2 === 0.30000000000000004`). In cross-border audits, even a 1-cent rounding drift across multiple fees, tax withholdings, and invoices breaks reconciliation (`Cent Conservation`).
2. **All stored and calculated amounts in CorridorAudit are converted at ingress into integer minor units** (`cents`, `yen`, `fils`) using currency-specific exponents (`MINOR_UNIT_EXPONENTS`), so additions, subtractions, and fee residuals are exact integer math.
3. **Identifier validation (`IBAN` & `BIC`) is also deterministic** (`validateIbanMod97` computes ISO 13616 Mod-97 digit-by-digit without overflowing 53-bit integers), so agents never guess checksum validity.

---

## 2. How `src/core/money.ts` Works Step by Step

### A. Currency-Aware Minor Unit Exponents (`getMinorDigits`)
Most currencies have 2 decimal places (`USD`, `EUR`, `GBP`), but not all:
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
2. If both `,` and `.` appear, whichever appears **last** is treated as the decimal separator (e.g., `"5.190,00"` strips `.` and turns `,` into `.`; `"5,190.00"` strips `,`).
3. If only `,` appears and there are `<= 3` digits after it, it treats `,` as a decimal point (`"5190,00"` → `"5190.00"`); otherwise `,` is stripped as a thousands separator.
4. Calls `toMinorUnits(num, currency)` → `Math.round(majorAmount * 10 ** digits)`.

### C. Cross-Currency Conversion Without Exponent Bugs (`convertMinorUnits`)
When converting `fromCurrency` to `toCurrency` (for example, `JPY` 0-decimal to `USD` 2-decimal, or `USD` 2-decimal to `KWD` 3-decimal):
```ts
const scale = 10 ** (toDigits - fromDigits)
return Math.round(amountMinor * scale * rate)
```
Why `10 ** (toDigits - fromDigits)` matters:
- `100` USD cents = `$1.00`, while `100` JPY yen = `¥100`.
- If you multiplied raw minor units directly by an FX rate without adjusting for `toDigits - fromDigits`, `USD ↔ JPY` and `USD ↔ KWD` would be off by a factor of `10x` or `100x`.
- Short-circuits when `fromUpper === toUpper` by returning `amountMinor` untouched (zero rounding error on same-currency corridors).

### D. Separating FX Spread from Short-Pay (`computeFxSpread`) & Cent Conservation (`computeCentProofVarianceMinor`)
Look at the exact reconciliation identity in `src/core/money.ts`:
```ts
midMarketExpectedMinor
- fxSpreadLossMinor
- deductedFeesMinor
- withholdingTaxMinor
- netSettledMinor
= unexplainedVarianceMinor
```
- **Same-currency (`fromUpper === toUpper`):** `fxSpreadLossMinor` and `fxSpreadBps` are forced to `0` (`midMarketExpectedMinor = instructedGrossMinor`).
- **Cross-currency with known bank rate (`bankAppliedRate`, e.g., MT103 `:36:`):** `fxSpreadLossMinor` is measured directly between `midMarketExpectedMinor` and `instructed * bankAppliedRate`, so any *additional* missing payout stays isolated in `unexplainedVarianceMinor` instead of getting disguised inside FX spread!
- **Withholding tax (`computeTaxWithholding`):** `Math.round((grossMinor * withholdingTaxRateBps) / 10000)` keeps tax in basis points (`1 bps = 0.01%`), avoiding `%` float conversions.

### E. Streaming Digit-by-Digit IBAN Mod-97 (`validateIbanMod97`)
An IBAN can be up to 34 characters, which expands to a ~36+ digit integer once letters (`A=10` ... `Z=35`) are substituted. JavaScript `Number.MAX_SAFE_INTEGER` is only ~16 digits (`9,007,199,254,740,991`), so `Number(ibanDigits) % 97` **silently loses precision and gives wrong checksums**!

Instead, `validateIbanMod97`:
1. Validates regex structure (`^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$`).
2. Moves the first 4 characters (`country + check digits`) to the end (`iban.slice(4) + iban.slice(0, 4)`).
3. Replaces `A–Z` with `10–35` (`ch.charCodeAt(0) - 55`).
4. Runs **incremental modulo arithmetic** character by character:
   ```ts
   let remainder = 0
   for (let i = 0; i < digits.length; i++) {
     remainder = (remainder * 10 + Number(digits[i])) % 97
   }
   ```
   Every intermediate `remainder * 10 + digit` is `< 980`, so it stays exact inside safe integer bounds. A valid ISO 13616 IBAN always ends with `remainder === 1`.

---

## 3. Honest Trade-Offs to Mention (Senior-Level Nuance)

If an interviewer pushes deeper:
> **Interviewer:** *"Wait — `convertMinorUnits` still does `Math.round(amountMinor * scale * rate)` using a JS `number` FX rate. Is that true arbitrary-precision decimal arithmetic?"*
- **Your honest answer:** **No — and we explicitly acknowledge that limit.** `amountMinor` storage and additions/subtractions are exact integer math, while FX rate conversion and tax bps rounding use IEEE-754 multiplication followed by `Math.round`. For bank-grade arbitrary-precision regulatory ledgers, we would replace FX/tax rounding steps with `BigInt` scaled fixed-point rational math or `decimal.js` with explicit banker's rounding (`HALF_EVEN`).
- **Second honesty point:** `MINOR_UNIT_EXPONENTS` covers common 0- and 3-decimal currencies explicitly and defaults others to `2`. A global catalog would pull the full ISO 4217 currency table.

---

## 4. Quick Follow-Up Cheat Sheet

- **Q:** *"Where does the LLM fit if TypeScript does all the math?"*  
  **A:** Agents decide *which* specialist checks to invoke, parse/match context across documents, attach `SourceRef[]` citations, and explain the findings — they **never** perform arithmetic in tokens.
- **Q:** *"How do you avoid confusion between FX spread loss and missing wire principal?"*  
  **A:** When `bankAppliedRate` is present, `computeFxSpread` computes FX loss strictly from `midMarketRate - bankAppliedRate`, leaving any extra shortfall visible in `unexplainedVarianceMinor` instead of burying it inside FX cost.
