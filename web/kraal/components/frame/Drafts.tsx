"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

interface Drafts {
  read(key: string): unknown;
  /** `undefined` forgets it. */
  write(key: string, value: unknown): void;
}

const DraftsContext = createContext<Drafts | undefined>(undefined);

/**
 * Long texts that are half-written. They are kept in memory while the frame is there, so that leaving a page by mistake
 * loses nothing; never in the browser's storage. They go when the session ends, with everything else, and before closing
 * the tab or reloading the browser asks. For texts with nobody's data.
 */
export function DraftsProvider({ children }: { children: React.ReactNode }) {
  const [kept] = useState(() => new Map<string, unknown>());
  const drafts = useMemo<Drafts>(
    () => ({
      read: (key) => kept.get(key),
      write: (key, value) => void (value === undefined ? kept.delete(key) : kept.set(key, value)),
    }),
    [kept],
  );
  useEffect(() => {
    const ask = (event: BeforeUnloadEvent) => {
      if (kept.size > 0) event.preventDefault();
    };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [kept]);
  return <DraftsContext value={drafts}>{children}</DraftsContext>;
}

/** What was being written here, if anything, and how to keep it or, with `undefined`, to forget it. */
export function useDraft<T>(key: string): [T | undefined, (value: T | undefined) => void] {
  const drafts = useContext(DraftsContext);
  if (!drafts) throw new Error("A draft has to be inside DraftsProvider.");
  const [value, setValue] = useState(() => drafts.read(key) as T | undefined);
  return [
    value,
    (next) => {
      drafts.write(key, next);
      setValue(next);
    },
  ];
}
