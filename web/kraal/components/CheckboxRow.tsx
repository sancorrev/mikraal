"use client";

import { useId } from "react";
import { Checkbox } from "./ui/checkbox";

interface CheckboxRowProps {
  label: string;
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
  isInvalid?: boolean;
  describedBy?: string;
  inputRef?: React.Ref<HTMLButtonElement>;
}

/** A box with its text: the whole line can be pressed. */
export function CheckboxRow({ label, isChecked, onChange, isInvalid, describedBy, inputRef }: CheckboxRowProps) {
  const id = useId();
  return (
    <div className="flex items-start">
      <Checkbox
        ref={inputRef}
        id={id}
        checked={isChecked}
        aria-invalid={isInvalid || undefined}
        aria-describedby={describedBy}
        onCheckedChange={(checked) => onChange(checked === true)}
        className="shrink-0"
      />
      <label htmlFor={id} className="flex min-h-control grow cursor-pointer items-center py-2 pr-3 pl-1 wrap-anywhere">
        {label}
      </label>
    </div>
  );
}
