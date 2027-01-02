import type { ERROR_CODES } from "./generated/error-codes";

/** Codes of our own, for when there is no answer from the server to read one from, and those its catalogue leaves out. */
export type LocalErrorCode = "offline" | "timeout" | "unknown" | "file-empty" | "file-too-large" | "file-type-not-allowed" | "file-not-uploaded" | "file-not-available";
export type ErrorCode = (typeof ERROR_CODES)[number] | LocalErrorCode;

/** A call that did not end well. Carries the stable `code`, never the body: it could have personal data. */
export class ApiError extends Error {
  constructor(
    /** A string and not `ErrorCode`: the server may be newer than this page and send one it does not know. */
    readonly code: ErrorCode | (string & {}),
    readonly status = 0,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

/** Any failure as an `ApiError`; also the one that cuts an answer while its body is being read. */
export function asApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(error instanceof DOMException && error.name === "TimeoutError" ? "timeout" : "unknown");
}
