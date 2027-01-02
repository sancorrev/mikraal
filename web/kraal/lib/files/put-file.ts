import { ApiError } from "../api/errors";

export interface Upload {
  uploadUrl: string;
  method: "PUT";
  headers: Readonly<Record<string, string>>;
}

/** Enough for 10 MB with a bad connection. */
const TIME_LIMIT_MS = 120_000;

/**
 * Sends a file straight to the store, with the address and the headers the server has given. Nothing of ours travels
 * there: no cookie and no account.
 */
export async function putFile({ uploadUrl, method, headers }: Upload, file: Blob, send: typeof fetch = fetch): Promise<void> {
  let response: Response;
  try {
    response = await send(uploadUrl, { method, headers, body: file, credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(TIME_LIMIT_MS) });
  } catch (error) {
    throw new ApiError(error instanceof DOMException && error.name === "TimeoutError" ? "timeout" : "offline");
  }
  if (!response.ok) throw new ApiError("file-not-uploaded", response.status);
}
