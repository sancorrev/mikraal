import type { MouseEvent } from "react";
import { nowAsked, phone, wasAsked } from ".";
import { ACTIVATE } from "./places";

/** Where the person was going when they were asked. In memory: after loading the page again, the home. */
let going: string | undefined;
export const wasGoing = () => going;

/**
 * After something was sent, the way on goes through the question of 34, only the first time and only if it can be
 * answered on this phone. Anything that fails does not get in the way.
 */
export async function afterSending(accountId: string | undefined, next: string, go: (href: string) => void) {
  const state = accountId && !wasAsked() ? await phone.state(accountId).catch(() => undefined) : undefined;
  if (state !== "off" && state !== "iphone") return go(next);
  nowAsked();
  going = next;
  go(ACTIVATE);
}

/** The same for a link to the home, which is still a link: with another button or key, the browser does what it does. */
export function goingHome(e: MouseEvent<HTMLAnchorElement>, accountId: string | undefined, go: (href: string) => void) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  void afterSending(accountId, "/inicio", go);
}
