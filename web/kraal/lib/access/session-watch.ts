import type { Send } from "../api/transport";
import { accessNeed } from "../api/access-need";
import { asApiError } from "../api/errors";
import type { IdleClock } from "./idle-clock";

/** `over`: there is no session any more. `group-changed`: another tab of this browser works now with another group. */
export type SessionChange = "over" | "group-changed";

/** The part of `BroadcastChannel` that is used: it reaches the other tabs, never the one that speaks. */
export type Tabs = Pick<BroadcastChannel, "postMessage" | "addEventListener">;

/**
 * Tells the frame that what is on screen no longer belongs there, whichever call found it out and in whichever tab: the
 * session and its group are the browser's, not the tab's. The message is only the word.
 */
export interface SessionWatch {
  sessionOver(): void;
  groupChanged(): void;
  subscribe(listener: (change: SessionChange) => void): () => void;
}

const isChange = (value: unknown): value is SessionChange => value === "over" || value === "group-changed";

export function createSessionWatch(tabs?: Tabs): SessionWatch {
  const listeners = new Set<(change: SessionChange) => void>();
  const tell = (change: SessionChange) => listeners.forEach((listener) => listener(change));
  tabs?.addEventListener("message", (event) => {
    const change: unknown = (event as MessageEvent).data;
    if (isChange(change)) tell(change);
  });
  return {
    sessionOver() {
      tell("over");
      tabs?.postMessage("over" satisfies SessionChange);
    },
    // This tab already knows, and starts again by itself.
    groupChanged: () => tabs?.postMessage("group-changed" satisfies SessionChange),
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** Sends as `send` does, and says it when an answer finds the session over. Every call counts as use of the session. */
export function watched(send: Send, watch: Pick<SessionWatch, "sessionOver">, clock: Pick<IdleClock, "used">): Send {
  return async (request) => {
    try {
      const response = await send(request);
      clock.used();
      return response;
    } catch (error) {
      if (accessNeed(asApiError(error)) === "sign-in") watch.sessionOver();
      throw error;
    }
  };
}
