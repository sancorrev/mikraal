"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { asApiError, type ApiError } from "./api/errors";

export type Opening<T> = { status: "closed" } | { status: "opening" } | { status: "open"; data: T } | { status: "failed"; problem: ApiError };

export interface OpeningControl<T> {
  opening: Opening<T>;
  /** Only from a press. While one is on its way or open, it does nothing. */
  open: () => void;
  /** Forgets what was opened. */
  close: () => void;
}

const CLOSED = { status: "closed" } as const;

/**
 * Something whose every reading is written down, such as a health record: it is asked for once for each press, never
 * because the screen appears, the connection comes back or something fails. It is forgotten when the screen goes away,
 * also into the browser's memory of pages, and an answer that arrives after that is not shown.
 */
export function useOpening<T>(load: (signal: AbortSignal) => Promise<T>): OpeningControl<T> {
  const [opening, setOpening] = useState<Opening<T>>(CLOSED);
  const current = useRef<AbortController>(undefined);

  const close = useCallback(() => {
    current.current?.abort();
    current.current = undefined;
    setOpening(CLOSED);
  }, []);

  const open = () => {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    const { signal } = controller;
    setOpening({ status: "opening" });
    load(signal).then(
      (data) => !signal.aborted && setOpening({ status: "open", data }),
      (error: unknown) => {
        if (signal.aborted) return;
        // It can be pressed again, and that will be another reading.
        current.current = undefined;
        setOpening({ status: "failed", problem: asApiError(error) });
      },
    );
  };

  useEffect(() => {
    // The browser may keep the page as it is and show it again when going back.
    const leave = () => flushSync(close);
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      current.current?.abort();
    };
  }, [close]);

  return { opening, open, close };
}
