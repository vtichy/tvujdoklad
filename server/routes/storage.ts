import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { Sealed } from '@tvujdoklad/core/crypto';
import type { AccountRoute, ServerContext } from '../app.ts';
import type { Account } from './auth.ts';
import { body, json } from '../http.ts';
import { reject } from '../auth.ts';
import {
  ciphertext,
  maxBlob,
  maxManifest,
  objectIds,
  storedEnvelope,
  uuid,
} from '../validation.ts';

const editorId = 'editor-state:cloud';
const blobPrefix = '/api/storage/blobs/';

export function requireStorage({ config, store }: ServerContext, accountId: string) {
  if (!config.selfHosted && (store.storageUntil(accountId) ?? 0) <= Date.now())
    reject(403, 'SUBSCRIPTION_REQUIRED', 'An active storage subscription is required for uploads.');
}

export function storageRoutes(context: ServerContext) {
  const { config, store } = context;

  function initialSetup(accountId: string) {
    return store.db
      .prepare('SELECT id,kind,source_id FROM account_setup WHERE account_id=?')
      .get(accountId);
  }
  const readVault: AccountRoute = async (request, response, who) => {
    const snapshot = store.transaction(() => {
      const stored = store.storedVault(who.id);
      return stored?.revision
        ? {
            revision: stored.revision,
            envelope: store.evidence(who.id).read(),
            editor: store.evidence(who.id).blob(editorId),
          }
        : null;
    });
    if (!snapshot) return json(response, 404, { code: 'REMOTE_VAULT_MISSING' });
    const etag = `"${snapshot.revision}"`;
    response.setHeader('ETag', etag);
    if (request.headers['if-none-match'] === etag) {
      response.writeHead(304);
      response.end();
      return;
    }
    return json(response, 200, snapshot);
  };

  const writeVault: AccountRoute = async (request, response, who) => {
    requireStorage(context, who.id);
    const input = (await body(request, maxManifest + maxBlob + 1024)) as {
      envelope: unknown;
      expected: unknown;
      objects: unknown;
      recordIds: unknown;
      editor?: unknown;
    };
    const envelope = storedEnvelope(input.envelope);
    if (input.expected !== null && !uuid(input.expected))
      reject(400, 'INVALID_CIPHERTEXT', 'Invalid expected revision.');
    if (input.editor !== undefined) {
      ciphertext(input.editor);
      if (Buffer.byteLength(JSON.stringify(input.editor)) > maxBlob)
        reject(413, 'REQUEST_TOO_LARGE', 'Encrypted editor exceeds the request limit.');
    }
    const objects = objectIds(input.objects, 10000);
    const records = objectIds(input.recordIds);
    const revision = randomUUID();
    store.transaction(() => {
      if ((store.storedVault(who.id)?.revision ?? null) !== input.expected)
        reject(409, 'REMOTE_WRITE_CONFLICT', 'The stored archive changed.');
      if (input.expected === null) {
        const setup = initialSetup(who.id);
        if (!setup || request.headers['x-tvujdoklad-setup'] !== setup.id)
          reject(409, 'SETUP_SOURCE_REQUIRED', 'Finish initialization on the original device.');
      }
      const database = store.evidence(who.id);
      const current = database.read();
      const editor = input.editor as Sealed | undefined;
      const keep = [...objects];
      if (editor !== undefined || database.blob(editorId)) keep.push(editorId);
      database.write(
        envelope,
        current?.revision ?? null,
        editor === undefined ? {} : { [editorId]: editor },
        keep,
        records,
      );
      if (store.usedBytes(who.id) > config.quotaBytes)
        reject(413, 'STORAGE_QUOTA_EXCEEDED', 'Encrypted storage quota exceeded.');
      store.saveVault(who.id, revision, input.expected as string | null);
    });
    return json(response, 200, { revision });
  };

  /** Handles `/api/storage/blobs/:id`; returns false when the method is not served. */
  async function blob(
    request: IncomingMessage,
    response: ServerResponse,
    who: Account,
    path: string,
  ): Promise<boolean> {
    if (!path.startsWith(blobPrefix)) return false;
    const id = path.slice(blobPrefix.length);
    if (!uuid(id)) reject(400, 'INVALID_ATTACHMENT_ID', 'Invalid encrypted object ID.');
    if (request.method === 'GET') {
      const sealed = store.evidence(who.id).blob(id);
      if (sealed) json(response, 200, sealed);
      else json(response, 404, { code: 'ATTACHMENT_MISSING' });
      return true;
    }
    if (request.method === 'PUT') {
      requireStorage(context, who.id);
      const input = await body(request, maxBlob);
      ciphertext(input);
      store.transaction(() => {
        requireStorage(context, who.id);
        const current = store.storedVault(who.id)?.revision ?? null;
        const count = store.db
          .prepare("SELECT count(*) AS count FROM ciphertext WHERE scope=? AND kind='blob'")
          .get(who.id)!.count as number;
        if (current === null && count >= 10000 && !store.evidence(who.id).blob(id))
          reject(413, 'TOO_MANY_OBJECTS', 'Encrypted object limit exceeded.');
        store.evidence(who.id).putBlob(id, input as Sealed, true);
        if (store.usedBytes(who.id) > config.quotaBytes)
          reject(413, 'STORAGE_QUOTA_EXCEEDED', 'Encrypted storage quota exceeded.');
        store.saveVault(who.id, current, current);
      });
      json(response, 200, { ok: true });
      return true;
    }
    return false;
  }

  return {
    accountRoutes: {
      'GET /api/storage/vault': readVault,
      'PUT /api/storage/vault': writeVault,
    } satisfies Record<string, AccountRoute>,
    blob,
  };
}
