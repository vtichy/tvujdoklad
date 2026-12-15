import { MAX_IMPORT_PAGES } from '@tvujdoklad/core/limits';
import { toBase64 } from '@tvujdoklad/core/crypto';

export interface PageImage {
  mimeType: string;
  base64: string;
}

const dotsPerInch = 200;
const longestSidePixels = 2400;

/** The ISDOC attached to an ISDOC.PDF, or null when the PDF carries none or cannot be opened. */
export async function embeddedIsdoc(bytes: Uint8Array): Promise<string | null> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (
    await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ).default;
  const loading = pdfjs.getDocument({ data: bytes.slice() });
  try {
    const pdf = await loading.promise;
    const attachments = [...((await pdf.getAttachments()) ?? [])];
    const isdoc = attachments.find(([, file]) => file.filename.toLowerCase().endsWith('.isdoc'));
    if (!isdoc) return null;
    return new TextDecoder().decode((await pdf.getAttachmentContent(isdoc[0])) ?? undefined);
  } catch {
    return null;
  } finally {
    await loading.destroy();
  }
}

/** Renders each PDF page in the browser, so the server and the AI provider receive images only. */
export async function pdfPageImages(bytes: Uint8Array): Promise<PageImage[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (
    await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ).default;
  const loading = pdfjs.getDocument({ data: bytes.slice() });
  try {
    const pdf = await loading.promise.catch(() => {
      throw new Error('IMPORT_PDF_UNREADABLE');
    });
    if (pdf.numPages > MAX_IMPORT_PAGES) throw new Error('IMPORT_TOO_MANY_PAGES');
    const pages: PageImage[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(dotsPerInch / 72, longestSidePixels / Math.max(size.width, size.height)),
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const image = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png'),
      );
      if (!image) throw new Error('IMPORT_PDF_UNREADABLE');
      pages.push({
        mimeType: 'image/png',
        base64: toBase64(new Uint8Array(await image.arrayBuffer())),
      });
      canvas.width = canvas.height = 0;
    }
    return pages;
  } finally {
    await loading.destroy();
  }
}
