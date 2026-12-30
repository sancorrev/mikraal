"use client";

import type { Option } from "@/lib/choices";
import { Picker, PickerItemContent, pickerItemLook } from "./ui/picker";
import { PopoverClose } from "./ui/popover";

interface FilterSelectProps<Id extends string> {
  /** What it chooses by: «Sección». */
  label: string;
  options: readonly Option<Id>[];
  value: Id;
  onChange: (id: Id) => void;
  /** The one that leaves nothing out. Without it, it only says which of several things is on screen. */
  every?: Id;
}

/** One control for each thing to choose by, however many choices it has. */
export function FilterSelect<Id extends string>({ label, options, value, onChange, every }: FilterSelectProps<Id>) {
  const chosen = options.find(({ id }) => id === value);
  return (
    <Picker label={label} value={chosen?.label ?? ""} count={chosen?.count} isNarrowing={every !== undefined && value !== every}>
      <ul>
        {options.map(({ id, label: name, count }) => (
          <li key={id}>
            <PopoverClose aria-current={id === value ? "true" : undefined} onClick={() => onChange(id)} className={pickerItemLook}>
              <PickerItemContent label={name} count={count} isChosen={id === value} />
            </PopoverClose>
          </li>
        ))}
      </ul>
    </Picker>
  );
}
