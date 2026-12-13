# Self-hosting

One container runs the app, its accounts and encrypted storage. On your own installation every
account stores evidence and can use AI import without a subscription. You maintain the server,
its updates and its backups; the program comes without warranty under AGPL-3.0-or-later.

To use the free program alone, without accounts or a server database, run
`docker compose -f compose.local.yml up --build -d` instead.

## Start

```sh
git clone https://github.com/vtichy/tvujdoklad.git
cd tvujdoklad
cp .env.example .env
docker compose up --build -d
```

Before the last command, set `TVUJDOKLAD_PUBLIC_URL` in `.env` to the exact HTTPS address. The
container listens on `127.0.0.1:8080` (`TVUJDOKLAD_PORT`); put an HTTPS reverse proxy such as
Caddy or nginx in front of it.

Open `/app?cloud&signup`, create your account and store the recovery key it shows. Then set
`TVUJDOKLAD_REGISTRATION_OPEN=false` and run `docker compose up -d` again, unless other people
should be able to register. Anyone who reaches the address can create an account while
registration is open.

The server stores ciphertext only. It never receives the account password or the key to the
evidence, so nobody can recover evidence whose password and recovery key are both lost.

## Settings

| Variable | Meaning |
| --- | --- |
| `TVUJDOKLAD_PUBLIC_URL` | Public HTTPS address of the installation. Required. |
| `TVUJDOKLAD_SELF_HOSTED` | `true` gives every account storage and AI import without payment. |
| `TVUJDOKLAD_REGISTRATION_OPEN` | `true` lets visitors create accounts. |
| `TVUJDOKLAD_COOKIE_SECURE` | Keep `true`; `false` only for plain HTTP on localhost. |
| `TVUJDOKLAD_TRUST_PROXY` | Set `true` only when the server is reachable solely through your reverse proxy and the proxy appends the client address to `X-Forwarded-For`. Rate limits then count per client instead of per proxy. |
| `TVUJDOKLAD_PORT` | Loopback port published by Compose, 8080 by default. |

Changes to `.env` take effect after `docker compose up -d`.

## AI import

AI import reads issued and received documents from PDF files and photographs. It works with
any service that offers the OpenAI-compatible `POST /chat/completions` API with image input and
JSON-schema structured output.

| Variable | Meaning |
| --- | --- |
| `TVUJDOKLAD_AI_ENABLED` | `true` turns the import on. |
| `TVUJDOKLAD_AI_BASE_URL` | Endpoint base ending before `/chat/completions`. |
| `TVUJDOKLAD_AI_API_KEY` | Bearer key; leave empty when the endpoint needs none. |
| `TVUJDOKLAD_AI_MODEL` | A vision model of that endpoint. There is no default. |
| `TVUJDOKLAD_AI_MONTHLY_LIMIT` | Attempts per account and month, failed ones included; 300 by default. |

For example, with Ollama on the same machine:

```sh
TVUJDOKLAD_AI_BASE_URL=http://host.docker.internal:11434/v1
TVUJDOKLAD_AI_API_KEY=
TVUJDOKLAD_AI_MODEL=<a local vision model>
```

Ollama must listen on an address the container can reach, for example
`OLLAMA_HOST=0.0.0.0`. Extraction quality depends on the model, so try it on a few synthetic
documents before relying on it.

Selected documents leave the browser in readable form, pass through server memory and go to the
configured endpoint. The app neither stores nor logs them; what the endpoint retains depends on
its provider, so read its terms before sending real documents. The consent dialog names the
endpoint's host. Pages are sent as images, at most twelve per document.

If your reverse proxy logs or buffers request bodies, switch that off for the import, otherwise
document content ends up on disk. For nginx: `proxy_request_buffering off`,
`proxy_buffering off`, `client_max_body_size 28m`, `access_log off` and a read timeout above
120 seconds.

## E-mail

E-mail is optional on your own installation. Without it new accounts sign in immediately, with
no address verification, and a forgotten account password cannot be reset: keep the password in
a password manager. Changing the password while signed in still works.

Verification and reset codes are sent through Scaleway Transactional Email, the only supported
mail provider. Set `SCW_SECRET_KEY`, `SCW_DEFAULT_PROJECT_ID` and `TVUJDOKLAD_MAIL_FROM`.

## Backups and updates

The `data` volume holds the SQLite database with accounts and all ciphertext.
`docker compose exec -T app node server/backup.ts` writes a consistent copy to `/data/backups`
while the container runs, checks it and keeps the six previous ones;
`docker compose exec -T app node server/verify-backup.ts /data/backups/<file>.sqlite` checks a
copy again later. Keep copies off the server and try a restore before you need one. Never restore over a running database.

A server backup does not replace the owners' own archives: each owner should still download
theirs in Vaše data → Stáhnout zálohu.

To update, back up, pull the repository and run `docker compose up --build -d`. Keep the previous
image and the backup that belongs to it, because rolling back the image does not undo a change in
the database. An open tab stays on the version it loaded, so reopen the application afterwards.

## Limits

An account may store 1 GiB in at most 10,000 objects of up to 20 MiB each. AI import accepts
files up to 20 MiB and handles one request per account at a time.
