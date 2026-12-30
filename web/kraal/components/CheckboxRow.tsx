"use client";

import { useId } from "react";
import { Checkbox } from "./ui/checkbox";

interface CheckboxRowProps {
  label: string;
  /** `indeterminate`: some of what it gathers. */
  isChecked: boolean | "indeterminate";
  onChange: (isChecked: boolean) => void;
  isInvalid?: boolean;
  describedBy?: string;
  inputRef?: React.Ref<HTMLButtonElement>;
}

/** A box with its text: the whole line can be pressed. The box is in line with the other fields; what can be pressed goes past it. */
export function CheckboxRow({ label, isChecked, onChange, isInvalid, describedBy, inputRef }: CheckboxRowProps) {
  const id = useId();
  return (
    <div className="-ml-3 flex items-start compact:-ml-2">
      <Checkbox
        ref={inputRef}
        id={id}
        checked={isChecked}
        aria-invalid={isInvalid || undefined}
        aria-describedby={describedBy}
        onCheckedChange={(checked) => onChange(checked === true)}
        className="shrink-0"
      />
      <label htmlFor={id} className="flex min-h-control grow cursor-pointer items-center py-2 pr-3 pl-1 wrap-anywhere compact:py-1">
        {label}
      </label>
    </div>
  );
}
