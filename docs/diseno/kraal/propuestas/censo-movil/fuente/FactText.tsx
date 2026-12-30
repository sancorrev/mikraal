import { Check, CircleAlert, Clock, Info, type LucideIcon } from "lucide-react";
import type { StatusKind } from "@/components/StatusChip";
import { cn } from "@/lib/cn";
import type { Fact } from "./person";

const ICONS: Readonly<Record<StatusKind, LucideIcon>> = { done: Check, action: CircleAlert, neutral: Clock, note: Info };
const INKS: Readonly<Record<StatusKind, string>> = {
  done: "text-small-strong text-settled-ink",
  action: "text-small-strong text-attention-ink",
  neutral: "text-small-strong text-ink",
  note: "text-small text-ink-soft",
};

/** A state with its icon and its word, and no background. */
export function FactText({ kind, label }: Fact) {
  const Icon = ICONS[kind];
  return (
    <span className={cn("flex min-w-0 items-start gap-1", INKS[kind])}>
      <Icon aria-hidden="true" strokeWidth={2.25} className="h-lh w-icon-sm shrink-0" />
      <span className="min-w-0 wrap-anywhere">{label}</span>
    </span>
  );
}
