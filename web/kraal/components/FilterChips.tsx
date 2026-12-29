"use client";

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
}

/** One choice among a few, as in the roster: the chosen one is purple, and says so to screen readers. */
export function FilterChips<Id extends string>({ label, options, value, onChange }: FilterChipsProps<Id>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const isChosen = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={isChosen}
            onClick={() => onChange(option.id)}
            className={cn(
              "pressable inline-flex min-h-control min-w-control items-center justify-center gap-2 corner px-4 py-2 text-small-strong transition-state",
              isChosen ? "bg-brand text-on-brand" : "bg-muted hover:bg-muted-strong",
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span className={cn("tabular-nums", !isChosen && "text-ink-soft")}>{option.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
