let workerConfigured = false;

async function getPdfjs() {
  // Use the browser build; worker loaded from CDN matching the installed version.
  const pdfjs = await import('pdfjs-dist');
  if (!workerConfigured && typeof window !== 'undefined') {
    const version = (pdfjs as { version?: string }).version || '4.10.38';
    pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`;
    workerConfigured = true;
  }
  return pdfjs;
}

export type PdfPreviewPage = {
  pageNumber: number;
  /** PNG data URL for the rendered page */
  dataUrl: string;
  width: number;
  height: number;
};

/**
 * Rasterize each PDF page to a PNG data URL for the builder preview canvas.
 * Preview and Download share the same source blob from exportResumePdf.
 */
export async function renderPdfBlobToPages(
  blob: Blob,
  scale = 1.5
): Promise<{ pages: PdfPreviewPage[]; pageCount: number }> {
  const pdfjs = await getPdfjs();
  const data = new Uint8Array(await blob.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const doc = await loadingTask.promise;

  try {
    const pages: PdfPreviewPage[] = [];
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const page = await doc.getPage(pageNumber);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not create canvas context for PDF preview.');
      }
      // pdfjs-dist v4 render params
      await (page.render as (params: {
        canvasContext: CanvasRenderingContext2D;
        viewport: typeof viewport;
      }) => { promise: Promise<void> })({
        canvasContext: ctx,
        viewport,
      }).promise;
      pages.push({
        pageNumber,
        dataUrl: canvas.toDataURL('image/png'),
        width: canvas.width,
        height: canvas.height,
      });
    }
    return { pages, pageCount: doc.numPages };
  } finally {
    await doc.destroy();
  }
}
