"use client";

import { useRef, useState } from "react";

export interface Action<Args extends unknown[]> {
  isBusy: boolean;
  /** Why the last attempt did not end well. */
  problem: unknown;
  run: (...args: Args) => Promise<void>;
}

/** Does something once at a time: a second press while it is on its way does nothing, not even before drawing again. */
export function useAction<Args extends unknown[] = []>(act: (...args: Args) => Promise<unknown>): Action<Args> {
  const isRunning = useRef(false);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<unknown>();

  async function run(...args: Args) {
    if (isRunning.current) return;
    isRunning.current = true;
    setIsBusy(true);
    setProblem(undefined);
    try {
      await act(...args);
    } catch (error) {
      setProblem(error);
    } finally {
      isRunning.current = false;
      setIsBusy(false);
    }
  }
  return { isBusy, problem, run };
}
