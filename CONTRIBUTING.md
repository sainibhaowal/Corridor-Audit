# Contributing to CorridorAudit

Thank you for your interest in contributing to **CorridorAudit**!

## Important Ground Rules

1. **Synthetic & Public Data Only:** Never commit real customer records, bank statements, IBANs, invoices, API keys, `.env` files, or `.vault-key` files. Use only synthetic fixtures (see [`dataset/`](./dataset/README.md)) and public ECB data.
2. **Integer Minor-Unit Math:** All monetary calculations must remain in integer minor units (`src/core/money.ts`) to prevent floating-point drift.
3. **Follow the Code of Conduct:** Please read and follow [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md).

---

## Local Development Setup

Requires **Node.js `>= 22.5.0`** (for built-in `node:sqlite`).

```bash
git clone https://github.com/sainibhaowal/Corridor-Audit.git
cd Corridor-Audit
npm ci
npm run dev
```

Open `http://127.0.0.1:3000`.

---

## Verification Before Opening a Pull Request

Every PR must pass type-checking, the full test suite, and the production build:

```bash
npm run typecheck
npm test
npm run build
```

---

## Pull Request Process

1. Fork the repository and create a focused feature/fix branch from `main`.
2. Keep changes scoped and add/update tests in `tests/` for new behavior or bug fixes.
3. Update relevant documentation in `README.md` or `docs/` when changing APIs or CLI/terminal commands.
4. Open a Pull Request describing **what** changed, **why**, and the test output observed.
