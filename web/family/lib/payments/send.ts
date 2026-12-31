import type { putFile } from "../documents/store";
import type { PageType } from "../documents/prepare";
import { ApiError } from "../http";
import { uuidv7 } from "../uuid";
import type { PaymentDetail, Payments } from "./types";

/** The file chosen as proof. It only lives in memory, until it is sent or the screen is left. */
export interface ChosenProof {
  /** Id of the proof: the same when trying again, so the server keeps one. */
  id: string;
  blob: Blob;
  mimeType: PageType;
  /** Its bytes are already on the server: trying again only sends it. */
  uploaded: boolean;
}

const NAME: Record<PageType, string> = { "application/pdf": "justificante.pdf", "image/jpeg": "justificante.jpg", "image/png": "justificante.png" };
/** After these, what was uploaded cannot be used: it needs another upload, with another id. */
const SPENT = ["file-not-uploaded", "file-not-available", "file-type-not-allowed", "file-too-large"];

/**
 * Uploads the proof and sends it. The treasury receives nothing until the last step. If something fails, calling it
 * again with what `keep` was given goes on from there.
 */
export async function sendProof(
  paymentId: string,
  chosen: ChosenProof,
  tools: { api: Pick<Payments, "startProof" | "sendProof">; put: typeof putFile },
  keep: (now: ChosenProof) => void,
  signal: AbortSignal,
  /** The other parts that the same transfer pays. */
  alsoPays: string[] = [],
): Promise<PaymentDetail> {
  let now = chosen;
  try {
    if (!now.uploaded) {
      // Never the name it has on the device: it can say who it is about.
      const upload = await tools.api.startProof(paymentId, { id: now.id, mimeType: now.mimeType, size: now.blob.size, name: NAME[now.mimeType], ...(alsoPays.length > 0 ? { alsoPays } : {}) });
      signal.throwIfAborted();
      await tools.put(upload, now.blob, () => undefined, signal);
      now = { ...now, uploaded: true };
      keep(now);
    }
    signal.throwIfAborted();
    return await tools.api.sendProof(paymentId, now.id);
  } catch (e) {
    if (e instanceof ApiError && SPENT.includes(e.code)) keep({ ...now, id: uuidv7(), uploaded: false });
    throw e;
  }
}
