"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../http";
import { uuidv7 } from "../uuid";
import type { Page } from "./deliver";
import { MAX_PAGES, preparePage } from "./prepare";

const release = (page: Page) => page.preview && URL.revokeObjectURL(page.preview);

/**
 * The pages chosen for a delivery. They only live in this component's memory: nothing is written to the device, and
 * their previews are released when they are removed, sent or the screen is left.
 */
export function usePages() {
  const [pages, setPages] = useState<Page[]>([]);
  const current = useRef<Page[]>([]);

  const set = useCallback((next: Page[]) => {
    current.current = next;
    setPages(next);
  }, []);

  const clear = useCallback(() => {
    current.current.forEach(release);
    set([]);
  }, [set]);

  useEffect(() => () => {
    current.current.forEach(release);
    current.current = [];
  }, []);

  /** Adds the files that can be sent. Throws the first reason why one could not, after adding the others. */
  const add = useCallback(
    async (files: readonly File[]) => {
      let problem: unknown;
      for (const file of files) {
        if (current.current.length >= MAX_PAGES) {
          problem ??= new ApiError("too-many-pages", 0);
          break;
        }
        try {
          const { blob, mimeType } = await preparePage(file);
          const preview = mimeType === "application/pdf" ? undefined : URL.createObjectURL(blob);
          set([...current.current, { key: uuidv7(), fileId: uuidv7(), blob, mimeType, preview, state: "ready", sent: 0 }]);
        } catch (e) {
          problem ??= e;
        }
      }
      if (problem !== undefined) throw problem;
    },
    [set],
  );

  const remove = useCallback(
    (key: string) => {
      const gone = current.current.find((p) => p.key === key);
      if (gone) release(gone);
      set(current.current.filter((p) => p.key !== key));
    },
    [set],
  );

  const change = useCallback((key: string, patch: Partial<Page>) => set(current.current.map((p) => (p.key === key ? { ...p, ...patch } : p))), [set]);

  return { pages, add, remove, change, clear };
}
