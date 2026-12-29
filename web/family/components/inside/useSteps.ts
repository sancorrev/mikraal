"use client";

import { useCallback, useEffect, useRef } from "react";
import { useStepNav } from "@/lib/step-nav";
import { useBackButton } from "./useBackButton";

/** What a form with steps that are not in the address needs (28, 30 and 31). */

/** Leaving it, and the phone's «back»: it goes to what the step on screen has put in `onBack`, or leaves. */
export function useWayOut(href: string) {
  const nav = useStepNav();
  const onBack = useRef<() => void>(undefined);
  const leaving = useBackButton(() => (onBack.current ? onBack.current() : leave()));
  const leave = useCallback(() => leaving(() => nav.leave(href)), [leaving, nav, href]);
  /** To another page, that takes the place of this one. */
  const go = useCallback((to: string) => leaving(() => nav.land(to)), [leaving, nav]);
  return { leave, go, onBack };
}
export type WayOut = ReturnType<typeof useWayOut>;

/** Puts what «back» does while this is on screen. */
export function useOnBack({ onBack }: WayOut, back: () => void) {
  onBack.current = back;
  useEffect(() => () => void (onBack.current = undefined), [onBack]);
}

/** Each step starts at the top, with its title read out. */
export function useStepStart(step: string) {
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>("main h1")?.focus();
  }, [step]);
}

/** Closing or reloading the page with something written: the browser asks with its own words. */
export function useAskBeforeUnload(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);
}
