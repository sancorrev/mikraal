"use client";

import { EVERY, type Choice } from "@/lib/choices";
import { FilterChips } from "./FilterChips";

interface ChoiceFilterProps {
  label: string;
  /** «Todas las secciones». */
  every: string;
  choices: readonly Choice[];
  value: string;
  onChange: (id: string) => void;
}

/** With just one choice there is nothing to filter. */
export function ChoiceFilter({ label, every, choices, value, onChange }: ChoiceFilterProps) {
  if (choices.length < 2) return null;
  const options = [{ id: EVERY, label: every }, ...choices.map(({ id, name }) => ({ id, label: name }))];
  return <FilterChips label={label} options={options} value={value} onChange={onChange} />;
}
