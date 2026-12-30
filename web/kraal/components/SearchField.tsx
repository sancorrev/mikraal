import { Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { Input } from "./ui/input";

interface SearchFieldProps {
  /** What it looks for: «Buscar por nombre». */
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

/** Looks among what is already on screen. The browser does not suggest what was looked for before. */
export function SearchField({ label, value, onChange, className }: SearchFieldProps) {
  return (
    <div className={cn("relative w-full", className)}>
      <Search aria-hidden="true" strokeWidth={1.75} className="pointer-events-none absolute inset-y-0 left-3 my-auto size-icon-md text-ink-soft compact:size-icon-sm" />
      <Input type="search" aria-label={label} placeholder={label} autoComplete="off" value={value} onChange={(event) => onChange(event.target.value)} className="pl-12 compact:pl-8" />
    </div>
  );
}
