"use client";

import { useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { FeatherTrio } from "@/components/ui";
import s from "./private.module.css";

/**
 * What must not be seen over a shoulder or stay behind (health data, package 07). Going to the background covers it, as far
 * as the browser lets a page do it. Leaving the page takes it out of memory, also from the copy the browser keeps for
 * «back»: coming back asks for it again.
 */
export function Private({ children }: { children: ReactNode }) {
  const [covered, setCovered] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    // At once: the browser may take its picture of the page right after this event.
    const visibility = () => flushSync(() => setCovered(document.visibilityState === "hidden"));
    const leave = () => flushSync(() => setGone(true));
    const back = () => setGone(false);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", back);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", back);
    };
  }, []);
  return (
    <>
      {!gone && children}
      {covered && <div className={s.cover} data-testid="cover"><FeatherTrio className={s.mark} color="var(--color-blanco)" /></div>}
    </>
  );
}
