import type { AccessNeed } from "@/lib/api/access-need";

/**
 * Where getting in will be plugged in: the way to the identity provider, for a new session or for the second
 * factor. Every screen that finds the session over ends up here, so nothing else has to change.
 *
 * It draws nothing yet on purpose: the access of the kraal (session in a cookie, second factor) is built apart,
 * and a button that goes nowhere would be worse than none.
 */
export function AccessAction(_: { need: AccessNeed }): React.ReactNode {
  return null;
}
