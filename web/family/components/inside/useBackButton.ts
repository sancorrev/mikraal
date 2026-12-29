"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * The phone's «back» inside a page with steps that are not in the address, because what they carry must not be in the
 * history either. It keeps one more entry, the same address, and each «back» comes to `onBack` instead of leaving.
 * Returns how to really leave: it takes that entry away first.
 */
export function useBackButton(onBack: () => void) {
  const handler = useRef(onBack);
  handler.current = onBack;
  const added = useRef(false);
  const leaving = useRef<() => void>(undefined);

  useEffect(() => {
    const add = () => window.history.pushState(null, "", window.location.href);
    if (!added.current) {
      added.current = true;
      add();
    }
    const popped = () => {
      const leave = leaving.current;
      if (leave) {
        leaving.current = undefined;
        leave();
        return;
      }
      add();
      handler.current();
    };
    window.addEventListener("popstate", popped);
    return () => window.removeEventListener("popstate", popped);
  }, []);

  return useCallback((leave: () => void) => {
    leaving.current = leave;
    window.history.back();
  }, []);
}
