"use client";

import { useCallback, useEffect, useState } from "react";
import { asApiError } from "./api/errors";
import { failed, LOADING, problemOf, reloading, type Resource } from "./resource";

/**
 * Loads something and says how it goes. It cancels the request when the screen closes, and asks again by itself when
 * the connection comes back. `load` has to be stable (outside the component, or with `useCallback`); without it, it waits.
 */
export function useResource<T>(load: ((signal: AbortSignal) => Promise<T>) | undefined): [Resource<T>, reload: () => void] {
  const [resource, setResource] = useState<Resource<T>>(LOADING);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    setResource(reloading);
    load(controller.signal).then(
      (data) => !controller.signal.aborted && setResource({ status: "ready", data }),
      (error: unknown) => !controller.signal.aborted && setResource((before) => failed(before, asApiError(error))),
    );
    return () => controller.abort();
  }, [load, attempt]);

  const offline = problemOf(resource)?.code === "offline";
  useEffect(() => {
    if (!offline) return;
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, [offline, reload]);

  return [resource, reload];
}
