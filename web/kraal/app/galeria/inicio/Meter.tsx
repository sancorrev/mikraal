import { cn } from "@/lib/cn";

interface MeterProps {
  value: number;
  max: number;
  /** Green only for what is settled, as everywhere else. */
  tone?: "settled" | "neutral";
  className?: string;
}

/** How much of the whole. It only repeats the figures written next to it, so screen readers do not hear it. */
export function Meter({ value, max, tone = "neutral", className }: MeterProps) {
  return (
    <div aria-hidden="true" className={cn("h-1 overflow-hidden rounded-full bg-muted-strong", className)}>
      <div className={cn("h-full rounded-full", tone === "settled" ? "bg-settled-ink" : "bg-control")} style={{ width: `${max && Math.min(100, (value / max) * 100)}%` }} />
    </div>
  );
}
