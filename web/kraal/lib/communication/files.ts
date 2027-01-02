import { ApiError } from "../api/errors";
import type { Attachment } from "./types";

/** What the server takes (S176). It looks again inside: this only helps before sending. */
export const MOST_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: readonly string[] = ["application/pdf", "image/jpeg", "image/png"] satisfies Attachment["mimeType"][];
export const ACCEPTED = TYPES.join(",");

/** Its type, or why it cannot be attached. */
export function mimeTypeOf({ type, size }: Pick<File, "type" | "size">): Attachment["mimeType"] {
  if (size === 0) throw new ApiError("file-empty");
  if (!TYPES.includes(type)) throw new ApiError("file-type-not-allowed");
  if (size > MAX_BYTES) throw new ApiError("file-too-large");
  return type as Attachment["mimeType"];
}
