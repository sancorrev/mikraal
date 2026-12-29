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
    case "session-closed":
    case "unauthenticated":
      return "signIn.sessionOver";
    case "terms-outdated":
      return "errors.termsOutdated";
    case "unavailable":
      return "errors.unavailable";
    default:
      return "errors.server";
  }
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

/** As the phone of DataChange in the contract. */
export const isPhone = (v: string) => /^\+?[0-9 ]{9,20}$/.test(v);
