import { accessNeed } from "./api/access-need";
import type { ApiError } from "./api/errors";

/** The state of what a screen loads. `problem` next to data: refreshing failed, and what was there stays in view. */
export type Resource<T> =
  | { status: "loading" }
  | { status: "ready"; data: T; problem?: ApiError }
  | { status: "failed"; problem: ApiError };

export const LOADING: Resource<never> = { status: "loading" };

/** Asking again keeps what is on screen; after a failure with nothing to show, it is loading again. */
export const reloading = <T>(before: Resource<T>): Resource<T> => (before.status === "ready" ? before : LOADING);

/** A failure keeps what was loaded, unless the session is over: then nothing personal stays on screen. */
export function failed<T>(before: Resource<T>, problem: ApiError): Resource<T> {
  return before.status === "ready" && !accessNeed(problem) ? { ...before, problem } : { status: "failed", problem };
}

export const problemOf = <T>(resource: Resource<T>): ApiError | undefined =>
  resource.status === "loading" ? undefined : resource.problem;
