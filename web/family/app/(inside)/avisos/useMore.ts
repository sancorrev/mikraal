"use client";

import { useRef, useState } from "react";

interface Page<X> {
  items: X[];
  hasMore: boolean;
}

/** The pages after the first one, one each time it is asked for. If one fails, what there was stays. */
export function useMore<X extends { id: string }>(first: Page<X>, next: (before: string) => Promise<Page<X>>) {
  const [after, setAfter] = useState<Page<X>>();
  const [state, setState] = useState<"still" | "loading" | "failed">("still");
  const busy = useRef(false);
  const items = [...first.items, ...(after?.items ?? []).filter((x) => !first.items.some((y) => y.id === x.id))];
  const more = async () => {
    const last = items.at(-1);
    if (!last || busy.current) return;
    busy.current = true;
    setState("loading");
    try {
      const page = await next(last.id);
      setAfter((a) => ({ items: [...(a?.items ?? []), ...page.items], hasMore: page.hasMore }));
      setState("still");
    } catch {
      setState("failed");
    }
    busy.current = false;
  };
  return { items, hasMore: after?.hasMore ?? first.hasMore, state, more };
}
