"use client";

import { cva } from "class-variance-authority";
import type { Option } from "@/lib/choices";
import { pressArea } from "./ui/press-area";

interface AnswerChipsProps<Id extends string> {
  /** What is being answered: «¿Se firma?». */
  label: string;
  options: readonly Option<Id>[];
  value: Id;
  onChange: (id: Id) => void;
}

const answer = cva([pressArea, "inline-flex min-h-button min-w-button items-center justify-center rounded-control border px-filter-x py-1 text-small-strong transition-state"], {
  variants: {
    isChosen: { true: "border-brand-ink bg-brand-soft text-ink", false: "border-line-strong bg-surface text-ink-soft hover:bg-muted hover:text-ink" },
  },
});

/** The answer of a form, among two or three, all in view. To narrow a list down there is `FilterSelect`. */
export function AnswerChips<Id extends string>({ label, options, value, onChange }: AnswerChipsProps<Id>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(({ id, label: name }) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)} className={answer({ isChosen: id === value })}>
          {name}
        </button>
      ))}
    </div>
  );
}
