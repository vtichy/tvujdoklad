import { MAX_ATTACHMENT_BYTES } from '@tvujdoklad/core/limits';
import { getAccountContext } from '../../../shared/account/context';
import { documentMimeType } from '@tvujdoklad/core/extraction';
import { parseIsdoc } from '@tvujdoklad/core/isdoc';
import { sha256, toBase64 } from '@tvujdoklad/core/crypto';
import {
  importDocuments,
  importedDocuments,
  type ImportOptions,
  type ImportResult,
} from '@tvujdoklad/core/import';
import { getSessionLifecycle, vaultSession } from '../../../shared/vault/session';
import { localMessage } from '../../../shared/api/messages';
import { embeddedIsdoc, pdfPageImages } from './pdfPages';
import { requestExtraction } from './extract';

function readableIsdoc(xml: string, kind: ImportOptions['kind']) {
  try {
    return parseIsdoc(xml, kind);
  } catch {
    return null;
  }
}

/**
 * Imports one selected file. An ISDOC, alone or attached to a PDF, is read in the browser without
 * an account. Other files go through paid AI extraction, which may find several documents in one
 * file; so does a PDF whose attached ISDOC the application cannot read. A file whose documents
 * are all in the ledger already is not read again.
 */
export async function uploadDocument(
  file: File,
  options: ImportOptions,
  signal: AbortSignal,
): Promise<ImportResult> {
  const lifecycle = getSessionLifecycle();
  const isdocFile = file.name.toLowerCase().endsWith('.isdoc');
  const mimeType = isdocFile ? 'text/xml' : documentMimeType(file);
  if (!mimeType || !file.size || file.size > MAX_ATTACHMENT_BYTES)
    throw new Error('Vyberte ISDOC, PDF, JPEG, PNG nebo WebP do 20 MB.');

  const bytes = new Uint8Array(await file.arrayBuffer());
  const { data, envelope } = await vaultSession.snapshot();
  const saved = importedDocuments(data, await sha256(bytes));
  if (saved.length)
    return {
      documents: saved.map((invoice) => ({ invoice, duplicate: true, warnings: [] })),
      failed: [],
    };

  const vaultId = envelope.id;
  const save = async (extraction: unknown) => {
    try {
      return await importDocuments(vaultSession, extraction, file, options, vaultId);
    } catch (cause) {
      throw new Error(localMessage(cause));
    }
  };

  const isdoc = isdocFile
    ? new TextDecoder().decode(bytes)
    : mimeType === 'application/pdf'
      ? await embeddedIsdoc(bytes)
      : null;
  const document = isdoc === null ? null : readableIsdoc(isdoc, options.kind);
  if (document) return save({ documents: [document] });
  if (isdocFile) throw new Error(localMessage(new Error('ISDOC_UNSUPPORTED')));
  const unreadIsdoc = isdoc === null ? '' : 'Vložený ISDOC aplikace načíst neumí. ';

  const access = getAccountContext();
  const accountId = access.accountId;
  if (!accountId) throw new Error(`${unreadIsdoc}AI import je dostupný po přihlášení k účtu.`);
  if (!access.aiAvailable)
    throw new Error(`${unreadIsdoc}${localMessage(new Error('SUBSCRIPTION_REQUIRED'))}`);

  const pages = await (
    mimeType === 'application/pdf'
      ? pdfPageImages(bytes)
      : Promise.resolve([{ mimeType, base64: toBase64(bytes) }])
  ).catch((cause) => {
    throw new Error(localMessage(cause));
  });
  if (signal.aborted) throw new DOMException('Import cancelled.', 'AbortError');

  const ensureSameSession = () => {
    if (lifecycle !== getSessionLifecycle() || getAccountContext().accountId !== accountId)
      throw new Error(localMessage(new Error('ACCOUNT_CHANGED')));
  };

  const result = await requestExtraction({
    accountId,
    name: file.name,
    pages,
    options,
    signal,
    ensureSameSession,
  });
  ensureSameSession();
  if (signal.aborted) throw new DOMException('Import cancelled.', 'AbortError');

  const imported = await save(result);
  if (unreadIsdoc)
    for (const item of imported.documents)
      item.warnings.unshift(`${unreadIsdoc}Údaje proto rozpoznala AI z tištěné podoby.`);
  return imported;
}
