"use client";

import { useId } from "react";
import { Field, FieldLabel } from "./ui/field";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Limit of the contract's field. */
  maxLength: number;
  /** For more than a line. */
  isLong?: boolean;
  isRequired?: boolean;
  isInvalid?: boolean;
  describedBy?: string;
  type?: "text" | "tel" | "email";
  /** The keyboard a phone offers. */
  inputMode?: "numeric";
}

/** A text with its name inside, as in the app. The browser does not remember what was written in it. */
export function TextField({ label, value, onChange, maxLength, isLong, isRequired, isInvalid, describedBy, type = "text", inputMode }: TextFieldProps) {
  const id = useId();
  const field = {
    id,
    value,
    maxLength,
    required: isRequired,
    autoComplete: "off",
    "aria-invalid": isInvalid || undefined,
    "aria-describedby": describedBy,
  };
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {isLong ? (
        <Textarea {...field} rows={3} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <Input {...field} type={type} inputMode={inputMode} onChange={(event) => onChange(event.target.value)} />
      )}
    </Field>
  );
}
