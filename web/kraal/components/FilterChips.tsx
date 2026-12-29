"use client";

import { cva } from "class-variance-authority";
import { cn } from "@/lib/cn";

export interface FilterOption<Id extends string> {
  id: Id;
  label: string;
  count?: number;
}

interface FilterChipsProps<Id extends string> {
  /** What it filters by: «Sección». */
  label: string;
  options: readonly FilterOption<Id>[];
  value: Id;
  onChange: (id: Id) => void;
  /** Whether it changes what is in view, and stays quiet, or it is an answer of a form. */
  look?: "filter" | "answer";
}

const option = cva("inline-flex items-center justify-center gap-2 rounded-control border transition-state", {
  variants: {
    look: {
      filter: "min-h-control-sm min-w-control-sm px-4 py-2 text-small-strong compact:gap-1 compact:px-2 compact:py-1",
      answer: "min-h-control min-w-control px-4 py-2 text-small-strong compact:px-3 compact:py-1",
    },
    isChosen: { true: "", false: "border-line-strong bg-surface text-ink-soft hover:bg-muted hover:text-ink" },
  },
  compoundVariants: [
    { look: "filter", isChosen: true, className: "border-control bg-muted text-ink" },
    { look: "filter", isChosen: false, className: "compact:border-transparent compact:bg-transparent" },
    { look: "answer", isChosen: true, className: "border-brand-ink bg-brand-soft text-ink" },
  ],
});

/** One choice among a few. The chosen one says so to screen readers. */
export function FilterChips<Id extends string>({ label, options, value, onChange, look = "filter" }: FilterChipsProps<Id>) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-2", look === "filter" && "compact:gap-1")}>
      {options.map(({ id, label: name, count }) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)} className={option({ look, isChosen: id === value })}>
          {name}
          {count !== undefined && <span className="text-ink-soft tabular-nums">{count}</span>}
        </button>
      ))}
    </div>
  );
}
