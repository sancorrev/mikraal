import { ApiError } from "../http";
import type { FileUpload } from "./types";

/**
 * Sends the bytes of one page to the file store, with the address and the headers the backend gave. Nothing of ours
 * travels there: no cookie, no account. XMLHttpRequest and not fetch, because only it says how much has been sent.
 */
export function putFile(upload: FileUpload, file: Blob, onProgress: (sent: number) => void, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cancelled = () => new DOMException("Cancelled", "AbortError");
    if (signal.aborted) return reject(cancelled());
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal.addEventListener("abort", abort, { once: true });
    xhr.onloadend = () => signal.removeEventListener("abort", abort);
    xhr.upload.onprogress = (e) => e.lengthComputable && e.total > 0 && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError("upload-refused", xhr.status)));
    xhr.onerror = () => reject(new ApiError("offline", 0));
    xhr.onabort = () => reject(cancelled());
    xhr.open(upload.method, upload.uploadUrl);
    for (const [name, value] of Object.entries(upload.headers)) xhr.setRequestHeader(name, value);
    xhr.send(file);
  });
}
