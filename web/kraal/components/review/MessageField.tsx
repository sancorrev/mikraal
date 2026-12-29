"use client";

import { CircleAlert } from "lucide-react";
import { useId } from "react";
import { useTexts } from "../Texts";
import { Field, FieldLabel } from "../ui/field";
import { Textarea } from "../ui/textarea";

interface MessageFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Limit of the contract's field. */
  maxLength: number;
  /** Who will read it, next to the field. */
  audience?: string;
  /** What is missing, once it has been tried to send without it. */
  missing?: string;
  isRequired?: boolean;
  fieldRef?: React.Ref<HTMLTextAreaElement>;
}

/** A text somebody will read: with who that is, what is missing and how much fits, all of it told to screen readers. */
export function MessageField({ label, value, onChange, maxLength, audience, missing, isRequired, fieldRef }: MessageFieldProps) {
  const t = useTexts();
  const id = useId();
  const described = [missing && `${id}-missing`, audience && `${id}-audience`, `${id}-count`];
  return (
    <div className="flex flex-col gap-2">
      <Field>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <Textarea
          ref={fieldRef}
          id={id}
          rows={4}
          required={isRequired}
          maxLength={maxLength}
          value={value}
          aria-invalid={missing ? true : undefined}
          aria-describedby={described.filter(Boolean).join(" ")}
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
      {missing && (
        <p id={`${id}-missing`} role="alert" className="flex items-center gap-2 text-small">
          <CircleAlert aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
          {missing}
        </p>
      )}
      {audience && (
        <p id={`${id}-audience`} className="text-small">
          {audience}
        </p>
      )}
      <p id={`${id}-count`} className="text-small text-ink-soft tabular-nums">
        {t("reason.count", { count: value.length, max: maxLength })}
      </p>
    </div>
  );
}
