# Tvůj Doklad

Invoicing and tax records for Czech OSVČ, with a Czech UI.

[![CI](https://github.com/vtichy/tvujdoklad/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/vtichy/tvujdoklad/actions/workflows/checks.yml)

[Try without an account](https://tvujdoklad.cz/app) · [Self-hosting](docs/self-hosting.md) · [Local MCP](docs/mcp.md) · [Report a bug](https://github.com/vtichy/tvujdoklad/issues/new)

Use synthetic data in bug reports and [report security issues privately](SECURITY.md).

![Issued invoices with synthetic data, showing payment status and the invoice editor](docs/demo-ledger.png)

## Scope

### Invoicing

- **Supported:** CZK invoices and credit notes, PDF export, payment QR codes, full and partial payments, ARES lookup, and foreign-currency invoices for services to businesses abroad, in and outside the EU.
- **Not supported:** domestic invoices in foreign currency, advance invoices (zálohové faktury), bank matching.

### VAT (DPH)

- **Supported:** domestic documents, services to businesses abroad, supported cross-border purchases with self-assessment (samovyměření), and XML exports for přiznání k DPH, kontrolní hlášení, and souhrnné hlášení.
- **Not supported:** OSS, domestic reverse charge, EU goods sales, non-EU imports and exports of goods.

### Income tax (2026)

- **Supported:** wizard for one flat-rate expense percentage (výdajový paušál), selected Czech income types and deductions, and figures to copy into přehledy OSVČ for ČSSZ and health insurers.
- **Not supported:** income tax XML export, social and health insurance calculations, payroll, tax advisory.

Always verify the output before filing. You submit all tax forms yourself. See the [detailed tax scope](https://tvujdoklad.cz/docs/danovy-rozsah).

## Architecture and data flow

### Workspace layout

| Directory | Role |
| --- | --- |
| `core/` | Ledger model, VAT and income tax calculations, XML exports, encryption, and `.vault` format. Shared by browser and Node. |
| `web/` | React client (Vite). Generates PDFs with `pdfmake` and previews them with `pdf.js`. |
| `server/` | Plain Node.js HTTP server: accounts, sessions, billing, opaque SQLite blob storage, and server-rendered public pages. |
| `mcp/` | Local stdio MCP server over `core/` for working with one `.vault` archive. |
| `scripts/` | Development, build, and schema validation scripts. |

### Storage and encryption

The ledger is an SQLite database (`sql.js` in the browser, `node:sqlite` in Node) with records encrypted using AES-256-GCM.

- **Browser (default):** Created on first run with no account needed. Stored in IndexedDB, with the data key wrapped by a non-exportable WebCrypto key.
- **Encrypted `.vault` archive:** Exported for backup or local MCP access. Wraps the same data key with a password (PBKDF2-SHA256) and a separate recovery key.
- **Local MCP server:** Opens one local `.vault` file through the same `core/` engine. See [docs/mcp.md](docs/mcp.md).
- **Optional sync server:** Stores only encrypted blocks, sizes, and revisions in SQLite for multi-device use.
- **Optional AI document import:** The only path that sends unencrypted content. After confirmation, selected document pages are sent as images through the server to the configured AI provider; the app does not store or log them. The provider's own data handling terms apply.

See [SECURITY.md](SECURITY.md) for what this does and does not protect against.

## Running with Docker

### Browser-only (no accounts, no database)

```sh
docker compose -f compose.local.yml up --build -d
```

Open `http://localhost:8080/app`.

### Full stack (accounts and encrypted sync)

Copy `.env.example` to `.env`, set `TVUJDOKLAD_PUBLIC_URL`, and run:

```sh
docker compose up --build -d
```

Run it behind an HTTPS reverse proxy. See [docs/self-hosting.md](docs/self-hosting.md) for configuration, backups, and updates.

## Development

Requires Node.js 24.12 or newer.

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run lint
```

- **Local dev servers:** `./scripts/run-dev.sh` starts the server; `npm run dev` starts the client with hot reload.
- **Demo data:** Load `web/public/demo-ledger.json` to test the UI with synthetic data.
- **Schema validation:** Validate exported XML against official schemas with `python3 scripts/validate-vat.py` and `python3 scripts/validate-income-tax.py` (requires Python 3 and `lxml`).
- **Format migrations:** `core/src/migrations.ts` upgrades older ledgers on open and refuses files written by a newer format version.

Browser tests require Playwright browsers and Poppler:

```sh
npx playwright install --with-deps chromium webkit
npm run build && npm run test:browser
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for code layout and contribution guidelines.

## Status

Maintained by one person. The calculations and cryptography have not been independently audited, and the software comes with no warranty. Check exported tax files before submitting them.

## License

AGPL-3.0-or-later; see [LICENSE](LICENSE) and [NOTICE](NOTICE). The Docker image serves its source at `/source.tar.gz` and dependency licenses at `/THIRD_PARTY_NOTICES.txt`.
