"use client";

import { cva } from "class-variance-authority";
import type { Option } from "@/lib/choices";

interface AnswerChipsProps<Id extends string> {
  /** What is being answered: «¿Se firma?». */
  label: string;
  options: readonly Option<Id>[];
  value: Id;
  onChange: (id: Id) => void;
}

const answer = cva("inline-flex min-h-control min-w-control items-center justify-center rounded-control border px-4 py-2 text-small-strong transition-state compact:px-3 compact:py-1", {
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
