# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `0.2.x` (`main`) | Yes |
| `< 0.2.0` | No |

---

## Security Architecture & Boundaries

CorridorAudit is designed for **synthetic and public ECB reference data** and enforces strict local/production boundaries:

- **API Key Isolation:** LLM provider keys configured in **System Settings** stay in server memory for the active session and are never written to SQLite or Git.
- **Encrypted Vault (`AES-256-GCM`):** Persisted integration tokens, trajectory payloads, and specialist checkpoints are encrypted at rest via `CORRIDOR_VAULT_KEY` (`src/core/security/vault.ts`).
- **Authentication & RBAC:**
  - Local loopback (`127.0.0.1` / `localhost`) supports local operator profiles with PBKDF2 password hashing and HTTP-only signed session cookies (`jose`).
  - Non-loopback / production deployments require `CORRIDOR_AUTH_MODE=cognito`, `CORRIDOR_VAULT_KEY`, and `CORRIDOR_CLAMD_HOST` (ClamAV `INSTREAM` scanning).
- **CSRF & SSRF Protection:** All mutating API routes verify same-origin headers, and generic provider sync endpoints block private/loopback IP targets.
- **Financial & Legal Scope:** CorridorAudit does not transmit funds, authenticate bank documents, or provide financial/legal advice.

---

## Reporting a Vulnerability

**Please do not open public GitHub issues for security vulnerabilities.**

Instead, report security issues privately through [GitHub Security Advisories](https://github.com/sainibhaowal/Corridor-Audit/security/advisories/new) or contact the repository maintainer directly with:

1. A description of the vulnerability and affected component/file.
2. Steps to reproduce or a minimal proof of concept.
3. Potential impact and any suggested remediation.

We aim to acknowledge reports within **48 hours** and provide a fix or mitigation plan promptly.
