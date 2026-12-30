import { useId } from "react";
import type { ActivityField } from "@/lib/activities/draft";
import { Missing } from "../Missing";
import { Field, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";

interface ShortFieldProps {
  field: ActivityField;
  label: string;
  /** What it means to leave it empty. */
  help?: string;
  type?: "text" | "date" | "time";
  inputMode?: "numeric" | "decimal";
  value: string;
  maxLength?: number;
  isRequired?: boolean;
  missing: string | undefined;
  onChange: (value: string) => void;
}

/** A line of the form, with what is missing in it next to it. */
export function ShortField({ field, label, help, isRequired, missing, onChange, ...input }: ShortFieldProps) {
  const id = useId();
  const described = [missing && `${id}-missing`, help && `${id}-help`].filter(Boolean).join(" ");
  return (
    <div data-field={field} className="flex min-w-0 flex-col gap-1">
      <Field>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <Input
          id={id}
          autoComplete="off"
          required={isRequired}
          aria-invalid={missing ? true : undefined}
          aria-describedby={described || undefined}
          {...input}
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
      <Missing id={`${id}-missing`} text={missing} />
      {help && (
        <p id={`${id}-help`} className="text-small text-ink-soft">
          {help}
        </p>
      )}
    </div>
  );
}
