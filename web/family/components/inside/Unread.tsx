"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { homeApi } from "@/lib/home/client";

interface Unread {
  /** Nothing while it is not known: never a zero that nobody said. */
  count?: number;
  /** A screen has just been told by the server, of everybody. */
  know: (count: number) => void;
  /** One has been read here. */
  oneLess: () => void;
}
const UnreadContext = createContext<Unread>({ know: () => undefined, oneLess: () => undefined });
export const useUnread = () => useContext(UnreadContext);

/** How many notices and announcements are not read, for the bar. Only the number, in memory and of the active group. */
export function UnreadProvider({ children }: { children: ReactNode }) {
  const [count, know] = useState<number>();
  const oneLess = useCallback(() => know((c) => (c === undefined ? c : Math.max(c - 1, 0))), []);
  const value = useMemo(() => ({ count, know, oneLess }), [count, oneLess]);
  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}

/** The number for the bar. `ask` when no screen says it: it is asked for once, and without an answer there is no number. */
export function useUnreadCount(ask: boolean) {
  const { count, know } = useUnread();
  const missing = ask && count === undefined;
  useEffect(() => {
    if (!missing) return;
    let live = true;
    homeApi.view().then(({ board }) => live && board && know(board.unreadAnnouncements + board.unreadNotices), () => undefined);
    return () => {
      live = false;
    };
  }, [missing, know]);
  return count;
}
