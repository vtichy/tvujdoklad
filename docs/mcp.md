# Local MCP server

The MCP server lets an agent running on your computer read, and if you allow it, change one encrypted Tvůj Doklad archive. It uses the same financial core as the application, so numbers, validation and tax outputs match what you see in the browser. It needs no browser session, account or subscription.

The server itself calls no AI provider. Whatever it returns to your agent is, however, processed by the provider of that agent.

## Setup

You need Node.js 24.12 or newer with the npm 11 it ships with, and a client that supports local stdio MCP servers. npm 12 builds the server but leaves the lockfile out of the bundled source.

1. In the application, choose Zálohovat → Stáhnout zálohu and keep a second copy of the downloaded `.vault` file somewhere safe.
2. Save the archive password in a private file. On Linux and macOS the file must belong to you and be readable by you only (`chmod 600`); on Windows restrict it to your account. Keep it out of reach of the agent's own file tools.
3. Build the server from this repository:

   ```sh
   npm ci --ignore-scripts
   npm run build:mcp
   ```

4. Register it in your client as a stdio command, with absolute paths:

   ```sh
   node /path/to/tvujdoklad/mcp/dist/mcp.mjs --vault /path/working.vault --password-file /private/password
   ```

Never paste a password or recovery key into a chat or a tool argument.

The server is read-only by default. Add `--write` to allow every change, including deletion and restoring history; restoring replaces the current working records. Restart the process to change the permission. Creating an archive and recovering one with a recovery key are done in the application.

## One writer at a time

Keep the archive closed everywhere else while the server runs. A `.mcp-lock` file coordinates MCP processes with each other, but it cannot stop another program from writing. The server notices outside changes through the file's identity and timestamps, on every read and again before each commit, and then refuses to continue. Symbolic and hard links are not supported.

Before its first write, each process saves an encrypted backup next to the archive. Backups are never removed automatically. Writes are SQLite transactions, and originals that did not change are not rewritten.

When you are done, stop the server and load the updated archive in the application with Zálohovat → Načíst zálohu. Loading replaces the evidence in that browser. Separate copies of an archive do not merge or synchronize.

| Error | What to do |
| --- | --- |
| `ARCHIVE_IN_USE` | Stop the other process. Remove a stale lock only once you are sure nobody is using the archive. |
| `ARCHIVE_CHANGED_EXTERNALLY` | Stop the server, compare the copies and reopen the right one. |
| `SECRET_FILE_NOT_PRIVATE` | Fix the owner and permissions of the password file. |
| `VAULT_UNLOCK_FAILED` | Check the archive and the password. If the password is lost, use the recovery key in the application. |
| `STALE_RECORD` / `LOCAL_WRITE_CONFLICT` | Read the current state and compare before sending a correction. |

## Working with the agent

Good instructions for the agent:

- Start with `get_status` and `get_profile`.
- Search for duplicates before creating a record.
- Keep original numbers, dates, currencies and amounts. Do not infer payments or missing tax facts; report open questions to the owner.
- Import invoices before their credit notes.
- Countries of contacts and the profile are ISO 3166-1 alpha-2 codes, such as `DE`. A Czech or English name is accepted and stored as its code; an unknown one returns `INVALID_COUNTRY`. Invoices keep the printed name.
- A saved invoice keeps the contact and profile details it was first saved with. After correcting a contact or the profile, save the invoice with `partner: null` or `issuer: null` to print the current details.

Every write carries a UUID `operationId`. If a response is lost or the result is uncertain, repeat the call with the same arguments and the same ID, even after a restart: it will not be applied twice. Different arguments under the same ID return `IDEMPOTENCY_CONFLICT`. An operation that was later undone by restoring history is not applied again by a retry. Corrections need the record's latest `localRevision`, deletion and restoration need the archive revision, and exchange-rate changes need the revision returned by `get_rates`.

`tools/list` returns the schemas. Lists take `offset` and `limit` (at most 100) and return `nextOffset`. Originals are passed one at a time as base64 with a MIME type and file name, up to 20 MiB decoded; your client may allow less.

`preview_vat` and `compare_filing` compare a VAT return (přiznání k DPH) or control statement (kontrolní hlášení) with a reference XML file. Matching totals alone prove little, and invoice values must never be changed just to match a reference. An export prepares a file; the owner reviews and submits it.

The core covers a limited Czech sole-trader scope: years 2024 to 2099, VAT rates 0, 12 and 21 %, and the currencies CZK, EUR, PLN and USD (issued invoices in CZK only).

## Limits

While the server runs, the unlocked archive key is in its process memory. Protect the process, the agent's logs and system dumps accordingly. The server has been run on Linux; Windows, macOS and individual desktop clients are untested.

The built package contains its licences and a `source.tar.gz` with the MCP server, the core modules it needs and the build inputs. It builds on its own with `npm ci --ignore-scripts` and `npm run build` inside the extracted `package` directory.
