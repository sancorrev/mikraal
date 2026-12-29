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
} as const;

interface FactsProps {
  facts: readonly Fact[];
  /** `narrow` when every value is a word or two. */
  size?: keyof typeof COLUMNS;
}

/** Names and values: nothing to compare and nothing to change. As many columns as fit, all alike; just one takes the whole width. */
export function Facts({ facts, size = "regular" }: FactsProps) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-4 compact:gap-y-3", facts.length > 1 && COLUMNS[size])}>
      {facts.map(({ id, label, value }) => (
        <div key={id ?? label} className="flex min-w-0 flex-col gap-1 compact:gap-0">
          <dt className="text-label text-ink-soft">{label}</dt>
          <dd className="wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
