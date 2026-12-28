import { ApiError } from "../http";
import { uuidv7 } from "../uuid";
import type { PageType } from "./prepare";
import type { putFile } from "./store";
import type { ChangeRequest, Deliveries } from "./types";

/** One page chosen by the person. It only lives in memory, until it is sent or the screen is left. */
export interface Page {
  key: string;
  /** Id of its upload: the same when trying again, so the server keeps one. */
  fileId: string;
  blob: Blob;
  mimeType: PageType;
  /** Address of the preview, inside this page. None for a PDF. */
  preview?: string;
  state: "ready" | "uploading" | "uploaded" | "failed";
  /** From 0 to 1. */
  sent: number;
}

export interface Delivery {
  /** Id of the request: the same when trying again, so a lost answer never leaves two. */
  requestId: string;
  memberId: string;
  typeId: string;
  expiresOn?: string;
}

const EXTENSION: Record<PageType, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

/** After these, the file on the server cannot be used: the page needs another upload, with another id. */
const SPENT = ["file-not-uploaded", "file-not-available", "file-type-not-allowed", "file-too-large"];

/**
 * Uploads the pages still to upload, one after another, and then sends the request. If something fails it stops: what is
 * already uploaded stays so, and calling it again goes on from there. The group receives nothing until the request.
 */
export async function deliver(
  delivery: Delivery,
  pages: readonly Page[],
  tools: { api: Pick<Deliveries, "startUpload" | "submit">; put: typeof putFile },
  change: (key: string, patch: Partial<Page>) => void,
  signal: AbortSignal,
): Promise<ChangeRequest> {
  const { memberId, typeId: documentTypeId } = delivery;
  for (const [i, page] of pages.entries()) {
    if (page.state === "uploaded") continue;
    change(page.key, { state: "uploading", sent: 0 });
    try {
      const upload = await tools.api.startUpload({
        id: page.fileId,
        memberId,
        documentTypeId,
        mimeType: page.mimeType,
        size: page.blob.size,
        // Never the name it has on the device: it can say who it is about.
        name: `pagina-${i + 1}.${EXTENSION[page.mimeType]}`,
      });
      signal.throwIfAborted();
      await tools.put(upload, page.blob, (sent) => change(page.key, { sent }), signal);
    } catch (e) {
      const spent = e instanceof ApiError && SPENT.includes(e.code);
      change(page.key, { state: signal.aborted ? "ready" : "failed", sent: 0, ...(spent ? { fileId: uuidv7() } : {}) });
      throw e;
    }
    change(page.key, { state: "uploaded", sent: 1 });
  }
  signal.throwIfAborted();
  try {
    return await tools.api.submit({
      id: delivery.requestId,
      memberId,
      documentTypeId,
      fileIds: pages.map((p) => p.fileId),
      ...(delivery.expiresOn ? { expiresOn: delivery.expiresOn } : {}),
    });
  } catch (e) {
    if (e instanceof ApiError && SPENT.includes(e.code)) {
      for (const page of pages) change(page.key, { state: "ready", sent: 0, fileId: uuidv7() });
    }
    throw e;
  }
}
