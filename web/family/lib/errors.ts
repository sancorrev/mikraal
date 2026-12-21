import type { MessageKey } from "@mikraal/common/i18n";
import { ApiError } from "./http";

/** The general message for an error that is not about one field. */
export function errorMessage(error: unknown): MessageKey {
  const code = error instanceof ApiError ? error.code : "server";
  switch (code) {
    case "offline":
      return "errors.offline";
    case "too-many-attempts":
      return "errors.tooManyAttempts";
    case "unavailable":
      return "errors.unavailable";
    default:
      return "errors.server";
  }
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
