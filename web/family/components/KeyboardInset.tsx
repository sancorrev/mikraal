"use client";

import { useEffect } from "react";

/**
 * On iPhone the keyboard covers the page instead of shrinking it. This keeps in `--teclado` how much of the
 * bottom it covers, so the fixed action sits above it. Elsewhere it stays at 0.
 */
export function KeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty("--teclado", `${Math.round(covered)}px`);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return null;
}
