import { cn } from "@/lib/cn";

export interface Fact {
  /** Only if two of them can have the same name. */
  id?: string;
  label: string;
  value: React.ReactNode;
}

const COLUMNS = {
  regular: "grid-cols-[repeat(auto-fill,minmax(min(13rem,100%),1fr))]",
  narrow: "grid-cols-[repeat(auto-fill,minmax(min(6rem,100%),1fr))]",
  lines: "grid-cols-[fit-content(40%)_minmax(0,1fr)]",
} as const;

interface FactsProps {
  facts: readonly Fact[];
  /** `narrow` when every value is a word or two; `lines` for one per line, with its name at the left: a short summary. */
  size?: keyof typeof COLUMNS;
}

/** Names and values: nothing to compare and nothing to change. As many columns as fit, all alike; just one takes the whole width. */
export function Facts({ facts, size = "regular" }: FactsProps) {
  const inLines = size === "lines";
  return (
    <dl className={cn("grid", inLines ? "gap-x-4 gap-y-2" : "gap-x-6 gap-y-4 compact:gap-y-3", (inLines || facts.length > 1) && COLUMNS[size])}>
      {facts.map(({ id, label, value }) => (
        <div key={id ?? label} className={inLines ? "col-span-2 grid grid-cols-subgrid items-baseline" : "flex min-w-0 flex-col gap-1 compact:gap-0"}>
          <dt className="text-label text-ink-soft">{label}</dt>
          <dd className="wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
