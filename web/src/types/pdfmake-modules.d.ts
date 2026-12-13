declare module 'pdfmake/build/pdfmake' {
  interface PdfDocument {
    getBuffer: (callback: (buffer: Uint8Array) => void) => void;
    download: (defaultFileName?: string, cb?: () => void) => void;
    open: (options?: unknown, win?: Window | null) => void;
  }

  interface PdfMake {
    vfs?: Record<string, string>;
    createPdf: (docDefinition: Record<string, unknown>) => PdfDocument;
  }

  const pdfMake: PdfMake;
  export default pdfMake;
}

declare module 'pdfmake/build/vfs_fonts' {
  const vfs: Record<string, string>;
  export default vfs;
}

declare module 'pdfmake/src/qrEnc.js' {
  const qrEncoder: {
    measure(options: { qr: string; fit: number; padding: number; eccLevel: 'M' }): {
      _width: number;
      _canvas: { x: number; y: number; w: number; h: number; color: string }[];
    };
  };
  export default qrEncoder;
}
