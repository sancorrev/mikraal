import type { ApiError } from "./errors";

/** What is missing to get in, as the server says it: a session, or its second factor. */
export type AccessNeed = "sign-in" | "second-factor";

const NEEDS: Readonly<Record<string, AccessNeed>> = {
  unauthenticated: "sign-in",
  "session-closed": "sign-in",
  "second-factor-required": "second-factor",
};

export const accessNeed = (error: ApiError): AccessNeed | undefined => NEEDS[error.code];
