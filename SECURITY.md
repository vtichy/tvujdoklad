# Security

Tvůj Doklad is maintained by one person and has had no independent security or cryptographic review. It is provided without warranty under AGPL-3.0-or-later. Check its financial outputs and keep your own backups.

## Reporting a problem

Write to the contact shown on the installation you use; for the hosted service that is the address in the footer of [tvujdoklad.cz](https://tvujdoklad.cz/). Describe the problem with made-up data. Please do not put financial records, passwords or recovery keys into a public issue.

## What is encrypted

Records, unfinished forms, history and original documents are encrypted on the device with AES-256-GCM before they are stored anywhere.

- **In the browser** the data key is wrapped by a non-exportable WebCrypto key and kept with the encrypted database in IndexedDB. The evidence reopens without a password. No account password, archive password or recovery key is stored for this.
- **For an account** the data key stays in memory and the evidence on the server. If you choose to stay signed in on a device, the key is also kept in IndexedDB, wrapped the same way, and the evidence is downloaded and opened without a password while the server session is valid. The password, the recovery key and the documents are not stored. Signing out removes the key, and so does the next opening of the application after the session expired. A changed account password makes the key unusable.
- **In an archive** the same key is wrapped by a password through PBKDF2-SHA256 with 600,000 iterations, and separately by a recovery key. Both are set at the first export.
- **On the server** only ciphertext, sizes, timestamps, opaque identifiers and account and payment data are stored. The server has no evidence key, so resetting an account password cannot open evidence; that takes the evidence password or its recovery key.

An authenticated index ties the encrypted records to a revision, and an imported database with unexpected tables, views or triggers is rejected. On the server, accounts are isolated from each other, storage is limited by quota and a stale revision cannot overwrite a newer one. Sessions use hashed tokens in HttpOnly, SameSite=Strict cookies with origin checks and expire after seven days, or 30 days after the last use on a device where you chose to stay signed in (the expiry moves at most once a day, and the cookies last a year). Password reset codes expire and end all sessions once used.

## What this does not protect against

- Anyone with access to the unlocked browser profile, a malicious extension or a script injected into the page can read the evidence. This includes account evidence on a device where you stayed signed in. The browser-held key is a convenience, not a barrier against the owner of the profile.
- You trust whoever serves you the application. A hostile update could expose plaintext.
- JavaScript cannot guarantee that secrets are wiped from memory.
- Deleting evidence does not erase copies in backups you or the operator hold, and cannot guarantee physical erasure from a disk.
- Clearing browser data without a downloaded archive loses the local evidence for good. If both the password and the recovery key of an archive are lost, nobody can recover it.
- The history helps you undo changes. It is not a tamper-proof audit trail and not proof that anything was filed.

## The local MCP server

The [MCP server](docs/mcp.md) unlocks one archive file that you choose, inside its own process. It is read-only unless started with `--write`, makes an encrypted backup before its first write and refuses to continue when the file changes underneath it. Keep the password file out of reach of the agent's own tools, and remember that the unlocked key is in that process's memory while it runs.

## Document import sends plaintext

Importing documents with AI is a separate transfer and the only one where content leaves the device unencrypted. After you agree, the pages of the documents you selected are sent as images through the server's memory to the AI endpoint the operator configured; the consent dialog names it. The application neither stores nor logs them. What the endpoint keeps depends on its provider. The rest of the evidence and its keys are never sent.

Treat imported values as unverified: the result is validated by the same rules as manual entry, but you still need to compare it with the original.
