"use client";

import { CircleCheck, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTexts } from "./Texts";
import { Button } from "./ui/button";

/** What has just been done with whoever was chosen. */
export interface SelectionDone {
  text: string;
  onClose: () => void;
}

interface SelectionDockProps {
  /** While choosing: how many, what can be done with them and how to leave it. */
  choosing?: { label: string; actions: React.ReactNode; onLeave: (isKeyboard: boolean) => void };
  done?: SelectionDone;
}

/**
 * On a phone, what can be done with whoever is chosen: under the thumb and always in view, however far down the list
 * somebody is. Then, in the same place, that it is done. It is always there, empty: the focus comes back to it when
 * the button that opened a dialog goes away.
 */
export function SelectionDock({ choosing, done }: SelectionDockProps) {
  const t = useTexts();
  const dock = useRef<HTMLDivElement>(null);

  // The page leaves its height free at the end, and whoever moves with the keyboard never lands behind it.
  useEffect(() => {
    const { style } = document.documentElement;
    const observer = new ResizeObserver(() => style.setProperty("--dock", `${dock.current?.offsetHeight ?? 0}px`));
    observer.observe(dock.current!);
    return () => {
      observer.disconnect();
      style.removeProperty("--dock");
    };
  }, []);

  return (
    <div ref={dock} tabIndex={-1} data-slot="selection-dock" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 focus-visible:-outline-offset-3 *:pointer-events-auto">
      <div role="status" className="empty:hidden">
        {done && (
          <div className="flex animate-appear items-center gap-3 bg-settled py-2 pr-2 pl-4 shadow-float">
            <CircleCheck aria-hidden="true" strokeWidth={2} className="size-icon-md shrink-0 text-settled-ink" />
            <p className="min-w-0 flex-1 text-small wrap-anywhere">{done.text}</p>
            <Button variant="ghost" size="icon" aria-label={t("common.close")} onClick={done.onClose}>
              <X aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
            </Button>
          </div>
        )}
      </div>
      {choosing && (
        <div role="group" aria-label={t("table.bulk")} className="flex animate-appear flex-wrap items-center gap-1 border-t border-line bg-surface py-2 pr-4 pl-2 shadow-float">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("table.leave")}
            onClick={({ currentTarget }) => choosing.onLeave(currentTarget.matches(":focus-visible"))}
          >
            <X aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
          </Button>
          <p role="status" className="min-w-0 flex-1 basis-1/4 text-small-strong">
            {choosing.label}
          </p>
          {choosing.actions}
        </div>
      )}
    </div>
  );
}
