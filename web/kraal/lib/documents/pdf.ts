import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";

/** Copied from the package by scripts/copy-pdf-reader.mjs, so it comes from this same domain. */
const READER = "/pdf";
GlobalWorkerOptions.workerSrc = `${READER}/pdf.worker.min.mjs`;

export interface Drawing {
  done: Promise<void>;
  cancel: () => void;
}

export interface Pdf {
  pages: number;
  /** Draws a page to a width of the screen, in its pixels. A new one on the same canvas needs the previous cancelled. */
  draw(page: number, canvas: HTMLCanvasElement, width: number): Drawing;
  close(): void;
}

const isCancelled = (error: unknown) => error instanceof Error && error.name === "RenderingCancelledException";

/**
 * Opens a PDF to be looked at. Only its pages are drawn: this reader runs the scripts, follows the links and fills the
 * forms of a PDF only with parts that are not here.
 */
export async function openPdf(content: Blob): Promise<Pdf> {
  const task = getDocument({
    data: new Uint8Array(await content.arrayBuffer()),
    enableXfa: false,
    standardFontDataUrl: `${READER}/standard_fonts/`,
    wasmUrl: `${READER}/wasm/`,
    // Nothing else is asked for on behalf of the file.
    stopAtErrors: false,
  });
  const document = await task.promise;
  return {
    pages: document.numPages,
    draw(number, canvas, width) {
      let isStopped = false;
      let stop = () => {};
      const done = (async () => {
        const page = await document.getPage(number);
        if (isStopped) return;
        const scale = width / page.getViewport({ scale: 1 }).width;
        const density = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale: scale * density });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(width)}px`;
        const rendering = page.render({ canvas, viewport });
        stop = () => rendering.cancel();
        await rendering.promise;
      })().catch((error: unknown) => {
        if (!isStopped && !isCancelled(error)) throw error;
      });
      return {
        done,
        cancel() {
          isStopped = true;
          stop();
        },
      };
    },
    close: () => void task.destroy(),
  };
}
