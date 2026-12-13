import { fail } from '@tvujdoklad/core/errors';
import { vaultSession } from './session';
const objectUrls = new Set<string>();
function objectUrl(blob: Blob) {
  const url = URL.createObjectURL(blob);
  objectUrls.add(url);
  return url;
}
export function disposeObjectUrls() {
  for (const url of objectUrls) URL.revokeObjectURL(url);
  objectUrls.clear();
}
export async function attachmentUrl(invoiceId: string, id: string): Promise<string> {
  const item = (await vaultSession.read()).attachments.find(
    (attachment) => attachment.invoiceId === invoiceId && attachment.id === id,
  );
  if (!item) fail('NOT_FOUND');
  // Force a download: imported HTML/SVG must never execute in the application origin.
  return objectUrl(
    new Blob([await vaultSession.attachment(item.id)], { type: 'application/octet-stream' }),
  );
}
export function downloadText(text: string, name: string, type = 'application/json') {
  download(new Blob([text], { type }), name);
}
export function downloadArchive(bytes: Uint8Array, name: string) {
  download(new Blob([new Uint8Array(bytes)], { type: 'application/vnd.sqlite3' }), name);
}
function download(blob: Blob, name: string) {
  const url = objectUrl(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
