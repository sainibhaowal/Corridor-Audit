# CorridorAudit 2-Minute Demo & Judge Walkthrough

Follow these steps to run a complete end-to-end demonstration of **CorridorAudit**:

---

## 1. Start the Workbench
```bash
git clone https://github.com/sainibhaowal/Corridor-Audit.git
cd Corridor-Audit
npm ci
npm run dev            # opens at http://127.0.0.1:1254
```
Open `http://127.0.0.1:1254` and open **System Settings** (bottom-left) to paste any supported LLM key (NVIDIA NIM, Google Gemini, Groq, OpenRouter, OpenAI, Anthropic, or local Ollama) and verify model discovery. Once live, `Configure LLM Key` hides automatically and the workspace displays **`> Waiting for Data . . .`**.

**No npm account needed** — runs entirely from local clone.

---

## 2. Trigger an Audit via Sidebar Drag-and-Drop (or Click)
1. Under **Autonomous Triggers** in the left sidebar, **drag and drop** any `.csv`, `.txt` (SWIFT MT103), `.xml` (`camt.053`), `.json`, text-based `.pdf`, or receipt image (`.png`, `.jpg`, `.jpeg`, `.webp`) directly onto **`Upload source`** (or click **`Upload source`** to pick a file). Images automatically use your Vision LLM or fall back to local `tesseract.js` OCR.
2. Watch the **inline progress indicator** right below `Upload source`:
   - `Uploading <filename>...` → `Processing & indexing to Raw Vault...` → `Ingested (N) · Live agents running`
3. A **top toast** confirms Raw Data Vault storage and switches you automatically to **Live Agent Stream**.

**Or upload via API (for CI/CD):**
```bash
curl -X POST http://127.0.0.1:1254/api/audit/upload \
  -H "Content-Type: application/json" \
  -d @dataset/upload-one-at-a-time/case-2026-001-wise-sha-fee.json
```

---

## 3. Watch the 4+1 Concurrent Mozaik Agents
In **Live Agent Stream** (mission-control console):
- **4 Specialists run in parallel**: `TermsAgent`, `FxBenchmarkAgent`, `WireDetectiveAgent`, `DuplicateAnomalyAgent` — each with live status, progress bar, and streaming narration.
- **Lead Auditor** (`AuditorAgent`) waits for all specialists, then runs integer minor-unit balance verification and `SourceRef[]` citation checks.
- High-risk cases pause at **`SettlementGateInterceptionHandler`** (amber panel): click **Approve**, **Reject & Steer** (with override instruction), or **Stop**.

---

## 4. Inspect, Preview & Export (`.pdf`, `.csv`, `.txt`, `.json`)
- Open **Corridor Summary** for live **Trend Chart**, **Stacked/Pie Leak Breakdown**, **Model & Agent Usage Meter**, **Case Risk Heat-Graph**, **Trust & Accuracy Proof** — click **Export Sheet (`.csv`)** / **Export All (`.json`)**.
- Open any completed case in **Case Inspector** (or **Preview Files** in **Artifacts** drawer):
  - **Trace Waterfall (Gantt) Tab:** Parallel millisecond timeline proving specialists ran concurrently before `AuditorAgent`.
  - **In-Built File Preview Tab:** Live inline **`.pdf`** report (`<iframe>`), parsed **`.csv`** table, **`.txt`** review request draft, **`.json`** audit payload.
- Open **Raw Vault** to inspect SHA-256 fingerprint, encrypted storage status, or reprocess/download original source payload.

---

## 5. CLI Headless Audit (for CI/CD)
```bash
npm run cli -- dataset/upload-one-at-a-time/case-2026-001-wise-sha-fee.json
# or globally:
npx github:sainibhaowal/Corridor-Audit dataset/upload-one-at-a-time/case-2026-001-wise-sha-fee.json
```
Outputs: verdict, money math, source references, plain-English summary.
