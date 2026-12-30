"use client";

import { useId } from "react";
import type { Option } from "@/lib/choices";
import { AnswerChips } from "./AnswerChips";
import { Field, FieldLabel } from "./ui/field";
import { Select } from "./ui/select";

interface ChoiceFieldProps<Id extends string> {
  label: string;
  /** What the choice means, under it. */
  help?: string;
  options: readonly Option<Id>[];
  value: Id;
  onChange: (id: Id) => void;
}

/** One among two or three, all in view. */
export function ChoiceField<Id extends string>({ label, help, ...choice }: ChoiceFieldProps<Id>) {
  return (
    <div className="flex flex-col gap-3 compact:gap-2">
      <p className="text-strong">{label}</p>
      <AnswerChips label={label} {...choice} />
      {help && <p className="text-small text-ink-soft">{help}</p>}
    </div>
  );
}

/** One among several, or with long names. With just one there is nothing to choose: it is said. */
export function SelectField<Id extends string>({ label, help, options, value, onChange }: ChoiceFieldProps<Id>) {
  const id = useId();
  const [only, ...others] = options;
  return (
    <div className="flex flex-col gap-2 compact:gap-1">
      {only && others.length === 0 ? (
        <p>
          <span className="block text-label text-ink-soft">{label}</span>
          {only.label}
        </p>
      ) : (
        <Field>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <Select
            id={id}
            value={value}
            aria-describedby={help && `${id}-help`}
            onChange={(event) => {
              const chosen = options.find((option) => option.id === event.target.value);
              if (chosen) onChange(chosen.id);
            }}
          >
            {options.map((option) => (
              <option key={option.id} value={option.id} disabled={option.isDisabled}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {help && <p id={`${id}-help`} className="text-small text-ink-soft">{help}</p>}
    </div>
  );
}
