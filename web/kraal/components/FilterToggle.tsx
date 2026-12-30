import { Check } from "lucide-react";
import { pickerLook } from "./ui/picker";

interface FilterToggleProps {
  /** What is left in view: «Documentación pendiente». */
  label: string;
  /** How many there are. */
  count?: number;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}

/** A filter that is only on or off: one button, never two. */
export function FilterToggle({ label, count, isOn, onChange }: FilterToggleProps) {
  return (
    <button type="button" aria-pressed={isOn} onClick={() => onChange(!isOn)} className={pickerLook({ isNarrowing: isOn })}>
      {isOn && <Check aria-hidden="true" strokeWidth={2} className="size-icon-sm" />}
      <span className="text-small-strong">{label}</span>
      {count !== undefined && <span className="text-ink-soft tabular-nums">{count}</span>}
    </button>
  );
}
