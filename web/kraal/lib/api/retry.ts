/**
 * When a call can be repeated without the person asking for it: only reads, and only after a failure that passes
 * by itself. A write is never repeated: it may have been done even if the answer was lost.
 */
const SAFE_METHODS = ["GET", "HEAD"];
const PASSING_FAILURES = [502, 503, 504];

/**
 * Reads that leave a trace. Each opening of a health record, a file or a signed copy is written down with who and
 * when, and the family sees it: repeating one on our own would record an opening nobody made.
 */
const RECORDED_READS = /\/(health|health-change-requests|files|signatures)(\/|$)/;

export function isRepeatable({ method, url }: Pick<Request, "method" | "url">): boolean {
  return SAFE_METHODS.includes(method) && !RECORDED_READS.test(new URL(url).pathname);
}

export const isPassingFailure = (status: number) => PASSING_FAILURES.includes(status);

/** Waits before the second and the third attempt, with some randomness so the clients do not all return at once. */
export const RETRY_WAITS_MS = [300, 900] as const;

export const withJitter = (ms: number, random = Math.random()) => Math.round(ms * (0.75 + random / 2));
