import { ApiError } from "./errors";
import { isPassingFailure, isRepeatable, RETRY_WAITS_MS, withJitter } from "./retry";

export type Send = (request: Request) => Promise<Response>;

export interface TransportOptions {
  send: Send;
  /** For each attempt. */
  timeoutMs?: number;
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
  isOnline?: () => boolean;
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), reject(signal.reason)), { once: true });
  });

const browserIsOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;

/**
 * A signal for one attempt, that stops when the person cancels or the time runs out, also while the answer is being
 * read. `stopped` fails then. By hand, and not with `AbortSignal.any`: Node can lose those signals when it frees memory,
 * and the request would never give up.
 */
function limited(cancellation: AbortSignal, timeoutMs: number) {
  const controller = new AbortController();
  const { signal } = controller;
  let hasRunOut = false;
  const cancel = () => controller.abort(cancellation.reason);
  const stopped = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason as Error), { once: true });
  });
  if (cancellation.aborted) cancel();
  else cancellation.addEventListener("abort", cancel, { once: true });
  setTimeout(() => {
    hasRunOut = !signal.aborted;
    controller.abort(new DOMException("The time ran out", "TimeoutError"));
  }, timeoutMs);
  return { signal, stopped, hasRunOut: () => hasRunOut };
}

/**
 * Sends a request with a time limit, repeats it only where that is safe, and turns every failure into an
 * `ApiError`. If whoever asked cancels, the cancellation goes through as it is: it is not a failure.
 */
export function createTransport({
  send,
  timeoutMs = 15_000,
  wait = pause,
  isOnline = browserIsOnline,
}: TransportOptions): Send {
  async function attempt(request: Request): Promise<Response> {
    if (!isOnline()) throw new ApiError("offline");
    const { signal, hasRunOut, stopped } = limited(request.signal, timeoutMs);
    try {
      return await Promise.race([send(new Request(request, { signal })), stopped]);
    } catch (error) {
      if (request.signal.aborted) throw error;
      throw new ApiError(hasRunOut() ? "timeout" : "offline");
    }
  }

  return async (request) => {
    const waits = isRepeatable(request) ? RETRY_WAITS_MS : [];
    for (const ms of waits) {
      try {
        const response = await attempt(request.clone());
        if (!isPassingFailure(response.status)) return await orProblem(response);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 0 || !isOnline()) throw error;
      }
      await wait(withJitter(ms), request.signal);
    }
    return orProblem(await attempt(request));
  };
}

/** The answer, or its `application/problem+json` as an error with the stable `code`. */
async function orProblem(response: Response): Promise<Response> {
  if (response.ok) return response;
  let code: string = "unknown";
  try {
    const problem = (await response.json()) as { code?: unknown } | null;
    if (typeof problem?.code === "string") code = problem.code;
  } catch {
    // Not a problem document (a proxy's page, for example): keep the general code.
  }
  throw new ApiError(code, response.status);
}
