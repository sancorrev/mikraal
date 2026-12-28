"use client";

import { useEffect, useState } from "react";
import { idleClock, sessionWatch } from "../api";

/** Why nothing of the group can be on screen. `idle`: nobody has used it for as long as a session lasts. */
export type SessionEnd = "over" | "idle";

/** Says when what is loaded has to go: the session is over, or this tab has been left alone. */
export function useSessionEnd(): SessionEnd | undefined {
  const [end, setEnd] = useState<SessionEnd>();

  useEffect(
    () =>
      sessionWatch.subscribe((change) => {
        // The other tab's group is now this one's too: everything on screen belongs to the previous one.
        if (change === "group-changed") location.replace("/");
        else setEnd("over");
      }),
    [],
  );

  useEffect(() => {
    if (end) return;
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      clearTimeout(timer);
      const left = idleClock.left();
      if (left <= 0) setEnd("idle");
      else timer = setTimeout(check, left);
    };
    check();
    // Timers stop while the computer sleeps: it is looked at again as soon as somebody comes back.
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [end]);

  // Going back in the browser can show a page as it was left, with what it had loaded: it is loaded again.
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => event.persisted && location.reload();
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);

  return end;
}
