/** Without use, the server ends a session of the kraal after two hours (S192). */
export const IDLE_LIMIT_MS = 2 * 60 * 60 * 1000;

/**
 * How long this tab has gone without asking the server for anything. The server decides when a session is over; this
 * only takes what was loaded off a screen nobody is using, without asking: a question would count as use and keep the
 * session alive.
 */
export interface IdleClock {
  used(): void;
  /** Milliseconds until the limit; zero or less, it has passed. */
  left(): number;
}

export function createIdleClock(limitMs = IDLE_LIMIT_MS, now: () => number = Date.now): IdleClock {
  let last = now();
  return {
    used: () => void (last = now()),
    left: () => last + limitMs - now(),
  };
}
