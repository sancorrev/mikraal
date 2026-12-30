"use client";

import { cva } from "class-variance-authority";
import { Check, CircleAlert, Clock, Info, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { useTexts } from "./Texts";

/**
 * - `done`: settled (up to date, signed, admitted).
 * - `action`: asks for something from whoever is looking.
 * - `neutral`: in someone else's hands, or still to come.
 * - `note`: a fact worth knowing before deciding, with nothing to do about it.
 */
export type StatusKind = "done" | "action" | "neutral" | "note";

/** One meaning, one colour: warm asks for something, green is settled and grey waits. Always with its icon and word. */
const chip = cva("inline-flex max-w-full items-center gap-2 overflow-hidden rounded-control py-1 text-chip compact:gap-1", {
  variants: {
    kind: {
      done: "bg-settled px-2 text-settled-ink",
      action: "bg-attention px-2 text-attention-ink",
      neutral: "bg-muted px-2 text-ink",
      note: "text-ink-soft",
    },
  },
});

const ICONS: Readonly<Record<StatusKind, LucideIcon>> = { done: Check, action: CircleAlert, neutral: Clock, note: Info };

export interface Status {
  kind: StatusKind;
  /** The state, always with a word. */
  label: string;
  /** What is cut when there is no room, «tarjeta sanitaria caducada». The full text is in the record. */
  detail?: string;
}

const INKS: Readonly<Record<StatusKind, string>> = {
  done: "text-small-strong text-settled-ink",
  action: "text-small-strong text-attention-ink",
  neutral: "text-small-strong text-ink",
  note: "text-small text-ink-soft",
};

const textOf = ({ label, detail }: Status) => (detail ? `${label} · ${detail}` : label);

/** The same without a background and whole, in a line of its own: for a list, where several would weigh too much. */
export function StatusText(status: Status) {
  const t = useTexts();
  const Icon = ICONS[status.kind];
  return (
    <span data-slot="status-text" className={cn("flex min-w-0 items-start gap-1", INKS[status.kind])}>
      <Icon aria-hidden="true" strokeWidth={2.25} className="h-lh w-icon-sm shrink-0" />
      <span aria-hidden="true" className="min-w-0 wrap-anywhere">
        {textOf(status)}
      </span>
      <span className="sr-only">{t("common.status", { status: textOf(status) })}</span>
    </span>
  );
}

/** Read aloud as «Estado: en revisión». It never leaves its column: it is the detail that is cut. */
export function StatusChip({ kind, label, detail, className }: Status & { className?: string }) {
  const t = useTexts();
  const text = textOf({ kind, label, detail });
  const Icon = ICONS[kind];
  return (
    <span data-slot="status-chip" className={cn(chip({ kind }), className)}>
      <Icon aria-hidden="true" strokeWidth={2.25} className="size-icon-md shrink-0 compact:size-3" />
      <span aria-hidden="true" className={cn("min-w-0", detail && "truncate")}>
        {text}
      </span>
      <span className="sr-only">{t("common.status", { status: text })}</span>
    </span>
  );
}
