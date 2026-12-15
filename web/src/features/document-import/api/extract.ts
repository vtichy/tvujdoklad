import type { ImportOptions } from '@tvujdoklad/core/import';
import { localMessage } from '../../../shared/api/messages';
import type { PageImage } from './pdfPages';

interface ExtractionRequest {
  accountId: string;
  name: string;
  pages: PageImage[];
  options: ImportOptions;
  signal: AbortSignal;
  /** Throws when the session or account changed while the request was running. */
  ensureSameSession: () => void;
}

/** Sends the selected document's page images to the paid AI import endpoint. */
export async function requestExtraction({
  accountId,
  name,
  pages,
  options,
  signal,
  ensureSameSession,
}: ExtractionRequest): Promise<{ documents: unknown }> {
  const response = await fetch('/api/ai/extract', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
    headers: { 'Content-Type': 'application/json', 'X-Tvujdoklad-Account': accountId },
    body: JSON.stringify({
      name,
      pages,
      kind: options.kind,
      documentType: options.documentType,
    }),
  });
  ensureSameSession();
  if (response.status === 401) window.dispatchEvent(new Event('dock:account-expired'));
  if (!response.ok) {
    const body = await response.json().catch(() => ({ code: 'AI_EXTRACTION_FAILED' }));
    throw new Error(localMessage(new Error(body.code)));
  }
  return response.json();
}
