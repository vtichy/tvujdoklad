import { AFRelationship, PDFDocument } from 'pdf-lib';

/**
 * Attaches the ISDOC to the PDF the way ISDOC.PDF prescribes: a file named `invoice.isdoc`, typed
 * `text/xml`, as an alternative of the printed document. The PDF itself does not claim PDF/A-3a,
 * which the standard also asks for and this output does not meet.
 */
export async function embedIsdoc(pdfBytes: Uint8Array, isdoc: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(pdfBytes);
  await pdf.attach(new TextEncoder().encode(isdoc), 'invoice.isdoc', {
    mimeType: 'text/xml',
    afRelationship: AFRelationship.Alternative,
  });
  return pdf.save({ useObjectStreams: false });
}
