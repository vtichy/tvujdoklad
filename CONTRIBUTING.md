# Contributing

Bug reports and pull requests are welcome. For anything larger than a fix, open an issue first so we can agree on the approach before you write the code.

Please use synthetic data everywhere: in issues, tests, screenshots and examples. Never post real invoices, passwords or recovery keys. `web/public/demo-ledger.json` is a made-up ledger you can load to see the interface with data in it.

## Where code goes

- `core/` holds every financial rule: the ledger, VAT, income tax, money arithmetic, encryption and the archive format. If the client, the server or the MCP server needs a calculation, it is added to `core/` with a test and called from there. There is never a second implementation.
- `web/src/` is layered as `app/` → `pages/` → `features/` → `shared/`, and a layer imports only from the layers to its right. A feature exposes what others may use through its `index.ts` and does not import another feature. Lint enforces these boundaries.
- `server/` handles accounts, billing and storage of ciphertext. It must never receive an evidence key.
- `mcp/` is a thin transport over `core/` for one archive file.

Inside a feature, pure functions and types live in `model/`, hooks in `hooks/`, requests in `api/` and components in `components/`. Model functions take what they need as arguments, including the current date, so they can be tested without a browser.

## Conventions

- TypeScript is strict. No `any`, no `@ts-ignore`, no disabled lint rules.
- A missing value is `null` on purpose. Keep absent data, an empty result and a failed operation distinguishable.
- Server messages are in English. The client translates known error codes into Czech and never shows a raw diagnostic to the user.
- Text in the interface is plain, formal Czech. When a label or behaviour changes, the help and the public pages change with it.
- When the stored shape of the ledger changes, raise the format version and add the upgrade step in `core/src/migrations.ts` with a test.
- Comments explain a reason or a surprising case, not what the next line does.

## Tests

Tests sit next to the code as `*.test.ts(x)`. Prefer tests that exercise real behaviour through the public surface, such as what is stored after a fresh read or what the user sees, and name each one with a plain sentence about a single outcome. When you remove a feature, remove its tests too.

## Before you send a change

```sh
npm run format
npm run lint && npm test && npm run build
```

If you changed a screen, also run `npm run build && npm run test:browser`.
