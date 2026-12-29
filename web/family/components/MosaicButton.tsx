"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

const KEPT = "mikraal-mosaic";
const REDUCE = "(prefers-reduced-motion: reduce)";
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(REDUCE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

const now = () => Number(document.timeline.currentTime ?? performance.now());
const isEntrance = (a: Animation) => (a as CSSAnimation).animationName === "mosaic-entrada";

/**
 * The mosaic's own clock, kept outside React and outside the DOM: the browser cancels CSS animations of a
 * screen it hides, so on return they are put back at these times. Entrance time runs while the screen is
 * visible; loop time also stops while the person has paused it.
 */
const clock = {
  started: false,
  entranceMs: 0,
  loopMs: 0,
  /** Timeline time when the entrance (and loop) clocks were last synced; null while stopped. */
  entranceSince: null as number | null,
  loopSince: null as number | null,
  paused: false,
  sync() {
    const t = now();
    if (this.entranceSince !== null) this.entranceMs += t - this.entranceSince, (this.entranceSince = t);
    if (this.loopSince !== null) this.loopMs += t - this.loopSince, (this.loopSince = t);
  },
  run(entrance: boolean, loop: boolean) {
    this.sync();
    const t = now();
    this.entranceSince = entrance ? t : null;
    this.loopSince = loop ? t : null;
  },
  /** Leaving for the provider's pages unloads this one: the times wait in the tab, with nothing personal. */
  keep() {
    this.sync();
    sessionStorage.setItem(KEPT, JSON.stringify([this.entranceMs, this.loopMs, this.paused]));
  },
  /** Only when coming back with the browser's «back»: any other visit starts from the beginning. */
  restore() {
    const kept = sessionStorage.getItem(KEPT);
    sessionStorage.removeItem(KEPT);
    const [visit] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    if (!kept || visit?.type !== "back_forward") return;
    [this.entranceMs, this.loopMs, this.paused] = JSON.parse(kept) as [number, number, boolean];
    this.started = true;
  },
};

/**
 * Makes the mosaic a button that pauses and resumes the loops. React only renders again on a tap: the
 * motion itself is CSS. With the tab hidden every animation stops, and it resumes where it was; so it does
 * when the person leaves the screen and comes back.
 */
export function MosaicButton({ pauseLabel, resumeLabel, children }: { pauseLabel: string; resumeLabel: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [paused, setPaused] = useState(() => clock.paused);
  const reduce = useSyncExternalStore(subscribe, () => window.matchMedia(REDUCE).matches, () => false);

  // On (re)appearing, put every animation at the clock's time before the first paint, then run the clock.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const animations = el.getAnimations({ subtree: true });
    if (!clock.started) clock.restore();
    setPaused(clock.paused);
    if (clock.started) {
      for (const a of animations) a.currentTime = isEntrance(a) ? clock.entranceMs : clock.loopMs;
    } else {
      // First appearance: CSS started before hydration, so the clock starts from the animations' own time.
      const first = animations.find((a) => !isEntrance(a)) ?? animations[0];
      clock.entranceMs = clock.loopMs = Number(first?.currentTime ?? 0);
    }
    clock.started = true;
    clock.run(!document.hidden, !document.hidden && !clock.paused);
    return () => clock.run(false, false);
  }, [reduce]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onVisibility = () => {
      el.classList.toggle("mosaic-hidden", document.hidden);
      clock.run(!document.hidden, !document.hidden && !clock.paused);
    };
    onVisibility();
    const onLeave = () => clock.keep();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onLeave);
    };
  }, [reduce]);

  const toggle = () => {
    clock.paused = !paused;
    clock.run(!document.hidden, !document.hidden && !clock.paused);
    setPaused(!paused);
  };

  const style: React.CSSProperties = { display: "block", width: "100%", padding: 0, border: 0, background: "transparent" };

  if (reduce) {
    // Nothing moves, so there is nothing to pause: not a button.
    return <div ref={ref as React.Ref<HTMLDivElement>} style={style}>{children}</div>;
  }
  return (
    <button
      ref={ref as React.Ref<HTMLButtonElement>}
      type="button"
      aria-label={paused ? resumeLabel : pauseLabel}
      className={paused ? "mosaic-paused" : undefined}
      onClick={toggle}
      style={{ ...style, cursor: "pointer" }}
    >
      {children}
    </button>
  );
}
