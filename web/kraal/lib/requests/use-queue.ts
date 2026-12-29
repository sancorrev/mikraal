"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { nextAfter } from "../review-queue";

/** What is said after resolving something, over the list. */
export interface Outcome {
  text: string;
}

export interface Queue<T> {
  /** What is still waiting, without what has just been resolved here. */
  waiting: readonly T[];
  openId: string | undefined;
  open: (id: string | undefined) => void;
  outcome: Outcome | undefined;
  /**
   * `id` is resolved, here or by somebody else: it leaves the list and, if it is still the open one, the next one opens.
   * `inView` are the ones on screen, as they are seen; if none is left there, it goes on with the rest.
   */
  settle: (id: string, text: string, inView: readonly string[]) => void;
}

/**
 * A list that is attended one by one. The open one is in the address (`/solicitudes/inscripciones/{id}`), so that
 * signing in again, going back and sharing the link with a colleague lead to it: it is only an id.
 */
export function useQueue<T extends { id: string }>(base: string, items: readonly T[], onSettled: () => void): Queue<T> {
  const path = usePathname();
  const openId = path.startsWith(`${base}/`) ? path.slice(base.length + 1) : undefined;
  const [settled, setSettled] = useState<ReadonlySet<string>>(new Set());
  const [outcome, setOutcome] = useState<Outcome>();
  const waiting = items.filter(({ id }) => !settled.has(id));

  const address = (id: string | undefined) => (id ? `${base}/${id}` : base);

  // With nothing else to open, the detail that had the focus is gone: it goes to the content, not to nowhere.
  const isDone = outcome !== undefined && openId === undefined;
  const wasDone = useRef(isDone);
  useEffect(() => {
    if (isDone && !wasDone.current) document.getElementById("content")?.focus();
    wasDone.current = isDone;
  }, [isDone]);

  return {
    waiting,
    openId,
    open(id) {
      setOutcome(undefined);
      if (id !== openId) window.history.pushState(null, "", address(id));
    },
    outcome,
    settle(id, text, inView) {
      const next = nextAfter(inView, id) ?? nextAfter(waiting.map((item) => item.id), id);
      setSettled((before) => new Set(before).add(id));
      setOutcome({ text });
      // The answer can arrive late: if another one has been opened meanwhile, it stays, with what is written in it.
      if (window.location.pathname === address(id)) window.history.replaceState(null, "", address(next));
      onSettled();
    },
  };
}
