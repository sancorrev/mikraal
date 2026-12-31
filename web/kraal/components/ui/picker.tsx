"use client";

import { cva } from "class-variance-authority";
import { Check, ChevronDown } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { pressArea } from "./press-area";

/** What changes which part of a list is in view. It stays quiet until it leaves something out. */
export const pickerLook = cva(
  [pressArea, "inline-flex min-h-button max-w-full items-center gap-2 rounded-control border px-filter-x py-1 text-left text-small text-ink transition-state hover:bg-muted [&_svg]:shrink-0"],
  { variants: { isNarrowing: { true: "border-control bg-muted", false: "border-line-strong bg-surface" } }, defaultVariants: { isNarrowing: false } },
);

interface PickerProps {
  /** What it chooses: «Sección». Always in view, next to what is chosen. */
  label: string;
  value: string;
  count?: number;
  /** It leaves something out. */
  isNarrowing?: boolean;
  /** A list of buttons or links with `pickerItemLook`; the chosen one, with `aria-current`. */
  children: ReactNode;
}

/** One control that says what is chosen. The choices are only in view while choosing. */
export function Picker({ label, value, count, isNarrowing, children }: PickerProps) {
  return (
    <Popover>
      <PopoverTrigger className={pickerLook({ isNarrowing })}>
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span className="text-ink-soft">{label}</span>
          {/* The number goes with the last word: on its own in another line it would be of nothing. */}
          <span className="min-w-0 wrap-anywhere">
            <span className="text-small-strong">{value}</span>
            {count !== undefined && <span className="text-ink-soft tabular-nums">{"\u00a0\u00a0"}{count}</span>}
          </span>
        </span>
        <ChevronDown aria-hidden="true" strokeWidth={1.75} className="size-icon-sm text-ink-soft" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={4}
        aria-label={label}
        onOpenAutoFocus={(event) => {
          const chosen = (event.currentTarget as HTMLElement).querySelector<HTMLElement>("[aria-current]");
          if (!chosen) return;
          event.preventDefault();
          chosen.focus();
        }}
        onKeyDown={moveWithArrows}
        className="min-w-(--radix-popover-trigger-width) p-1"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

const STEPS: Readonly<Record<string, (from: number, last: number) => number>> = {
  ArrowDown: (from, last) => Math.min(from + 1, last),
  ArrowUp: (from) => Math.max(from - 1, 0),
  Home: () => 0,
  End: (_, last) => last,
};

/** Besides the tabulator, as in any list that opens. */
function moveWithArrows(event: KeyboardEvent<HTMLElement>) {
  const step = STEPS[event.key];
  if (!step) return;
  event.preventDefault();
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>("a[href], button")];
  items[step(items.indexOf(document.activeElement as HTMLElement), items.length - 1)]?.focus();
}

export const pickerItemLook = cn(
  "flex min-h-control w-full items-center gap-2 rounded-control py-2 pr-3 pl-2 text-left text-small text-ink transition-state",
  "hover:bg-muted focus-visible:-outline-offset-2 compact:min-h-control-sm compact:py-1",
);

/** What is read in a choice. The mark keeps its place in all of them, so that their names are in line. */
export function PickerItemContent({ label, count, isChosen }: { label: string; count?: number; isChosen: boolean }) {
  return (
    <>
      <Check aria-hidden="true" strokeWidth={2} className={cn("size-icon-sm shrink-0", !isChosen && "invisible")} />
      <span className="flex min-w-0 grow items-baseline justify-between gap-6">
        <span className="min-w-0 wrap-anywhere">{label}</span>
        {count !== undefined && <span className="text-ink-soft tabular-nums">{count}</span>}
      </span>
    </>
  );
}
