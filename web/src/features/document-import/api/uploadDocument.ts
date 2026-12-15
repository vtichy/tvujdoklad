import { MAX_ATTACHMENT_BYTES } from '@tvujdoklad/core/limits';
import { getAccountContext } from '../../../shared/account/context';
import { documentMimeType } from '@tvujdoklad/core/extraction';
import { toBase64 } from '@tvujdoklad/core/crypto';
import { importDocuments, type ImportOptions, type ImportResult } from '@tvujdoklad/core/import';
import { getSessionLifecycle, vaultSession } from '../../../shared/vault/session';
import { localMessage } from '../../../shared/api/messages';
import { pdfPageImages } from './pdfPages';
import { requestExtraction } from './extract';

/** Imports one selected file through paid AI extraction; one file may yield multiple documents. */
export async function uploadDocument(
  file: File,
  options: ImportOptions,
  signal: AbortSignal,
): Promise<ImportResult> {
  const lifecycle = getSessionLifecycle();
  const mimeType = documentMimeType(file);
  if (!mimeType || !file.size || file.size > MAX_ATTACHMENT_BYTES)
    throw new Error('Vyberte PDF, JPEG, PNG nebo WebP do 20 MB.');

  const bytes = new Uint8Array(await file.arrayBuffer());
  const { envelope } = await vaultSession.snapshot();

  const access = getAccountContext();
  const accountId = access.accountId;
  if (!accountId) throw new Error('AI import je dostupný po přihlášení k účtu.');
  if (!access.aiAvailable) throw new Error(localMessage(new Error('SUBSCRIPTION_REQUIRED')));

  const vaultId = envelope.id;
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

  try {
    return await importDocuments(vaultSession, result, file, options, vaultId);
  } catch (cause) {
    throw new Error(localMessage(cause));
  }
}
