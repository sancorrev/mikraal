"use client";

import { EVERY, type Choice } from "@/lib/choices";
import { FilterSelect } from "./FilterSelect";

interface ChoiceFilterProps {
  label: string;
  /** «Todas». */
  every: string;
  choices: readonly (Choice & { count?: number })[];
  value: string;
  onChange: (id: string) => void;
}

/** With just one choice there is nothing to filter. */
export function ChoiceFilter({ label, every, choices, value, onChange }: ChoiceFilterProps) {
  if (choices.length < 2) return null;
  const options = [{ id: EVERY, label: every }, ...choices.map(({ id, name, count }) => ({ id, label: name, count }))];
  return <FilterSelect label={label} options={options} value={value} every={EVERY} onChange={onChange} />;
}
