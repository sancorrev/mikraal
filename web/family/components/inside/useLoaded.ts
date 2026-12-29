"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/http";
import { useRefreshGroups } from "./InsideProvider";

interface Loaded<T> {
  data?: T;
  /** When `data` came, to say how old it is without a connection. */
  at?: string;
  error?: unknown;
  loading: boolean;
}

/**
 * Something the server knows, kept only in memory while the screen is open. `key` says what is asked for. If asking again
 * fails, what there was stays, with the error beside it. It tries again on its own only when the connection comes back,
 * and with `watch` also when the person comes back to the app.
 */
export function useLoaded<T>(key: string, load: () => Promise<T>, watch = false) {
  const refresh = useRefreshGroups();
  const [state, setState] = useState<Loaded<T>>({ loading: true });
  const [attempt, setAttempt] = useState(0);
  const current = useRef(load);
  current.current = load;
  const failed = useRef(false);
  const refreshed = useRef(false);
  const reload = useCallback(() => setAttempt((a) => a + 1), []);

  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    current.current().then(
      (data) => {
        if (!live) return;
        failed.current = false;
        setState({ data, at: new Date().toISOString(), loading: false });
      },
      (error: unknown) => {
        if (!live) return;
        failed.current = true;
        setState((s) => ({ ...s, error, loading: false }));
        if (error instanceof ApiError && error.code === "no-active-group" && !refreshed.current) {
          refreshed.current = true;
          refresh();
        }
      },
    );
    return () => {
      live = false;
    };
  }, [key, attempt, refresh]);

  useEffect(() => {
    const online = () => failed.current && reload();
    const visible = () => watch && document.visibilityState === "visible" && reload();
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [reload, watch]);

  /** Puts a newer answer in its place, without asking again. */
  const replace = useCallback((data: T) => setState({ data, at: new Date().toISOString(), loading: false }), []);
  return { ...state, reload, replace };
}
