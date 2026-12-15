import type { AccountRoute, ServerContext } from '../app.ts';
import { MAX_ATTACHMENT_BYTES, MAX_IMPORT_PAGES } from '../../core/src/limits.ts';
import { body, json } from '../http.ts';
import { reject } from '../auth.ts';
import {
  aiEntitled,
  extractionReady,
  extractDocuments,
  type ExtractionInput,
} from '../extraction.ts';
import { maxBlob } from '../validation.ts';

const extractionFailures = [
  'AI_USAGE_LIMIT',
  'AI_INCOMPLETE',
  'AI_RESPONSE_TOO_LARGE',
  'INVALID_EXTRACTION',
];

function invalidDocument(input: ExtractionInput) {
  return (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).sort().join(',') !== 'documentType,kind,name,pages' ||
    !['issued', 'received'].includes(input.kind) ||
    !['invoice', 'receipt'].includes(input.documentType) ||
    typeof input.name !== 'string' ||
    input.name.length > 500 ||
    !Array.isArray(input.pages) ||
    !input.pages.length ||
    input.pages.length > MAX_IMPORT_PAGES ||
    input.pages.some(
      (page) =>
        !page ||
        typeof page !== 'object' ||
        Object.keys(page).sort().join(',') !== 'base64,mimeType' ||
        !['image/png', 'image/jpeg', 'image/webp'].includes(page.mimeType) ||
        typeof page.base64 !== 'string' ||
        !page.base64 ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(page.base64),
    )
  );
}

export function aiRoutes({ config, store, provider }: ServerContext) {
  const running = new Set<string>();

  const extract: AccountRoute = async (request, response, who) => {
    if (!extractionReady(config))
      reject(503, 'AI_DISABLED', 'Document extraction is not configured.');
    if (!aiEntitled(config, store, who.id))
      reject(403, 'SUBSCRIPTION_REQUIRED', 'A paid subscription is required.');
    if (running.has(who.id) || running.size >= 4)
      reject(429, 'AI_BUSY', 'Document extraction is busy.');
    running.add(who.id);
    try {
      const input = (await body(request, maxBlob)) as ExtractionInput;
      if (invalidDocument(input))
        reject(400, 'INVALID_DOCUMENT', 'Provide one to twelve page images.');
      const size = input.pages.reduce(
        (total, page) => total + Buffer.byteLength(page.base64, 'base64'),
        0,
      );
      if (size > MAX_ATTACHMENT_BYTES)
        reject(400, 'INVALID_DOCUMENT', 'The page images must not exceed 20 MB in total.');
      if (!store.reserveExtraction(who.id, config.aiMonthlyLimit))
        reject(429, 'AI_MONTHLY_LIMIT', 'The monthly document processing limit has been reached.');
      const abort = new AbortController();
      response.once('close', () => {
        if (!response.writableEnded) abort.abort();
      });
      try {
        return json(response, 200, {
          documents: await extractDocuments(
            config,
            input,
            provider,
            AbortSignal.any([abort.signal, AbortSignal.timeout(120000)]),
          ),
        });
      } catch (cause) {
        const code =
          cause instanceof Error && extractionFailures.includes(cause.message)
            ? cause.message
            : 'AI_EXTRACTION_FAILED';
        reject(502, code, 'Document extraction failed.');
      }
    } finally {
      running.delete(who.id);
    }
  };

  return { 'POST /api/ai/extract': extract } satisfies Record<string, AccountRoute>;
}
