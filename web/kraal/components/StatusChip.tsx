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

/** Only what asks for something has a background. The others are told apart by their icon, and always by their word. */
const chip = cva("inline-flex max-w-full items-center gap-2 overflow-hidden py-1 text-small-strong", {
  variants: {
    kind: {
      done: "text-ink",
      action: "rounded-control bg-brand px-3 text-on-brand",
      neutral: "text-ink",
      note: "text-ink",
    },
  },
});

const MARKS: Readonly<Record<StatusKind, { icon: LucideIcon; className?: string }>> = {
  done: { icon: Check, className: "rounded-full bg-brand p-1 text-on-brand" },
  action: { icon: CircleAlert },
  neutral: { icon: Clock },
  note: { icon: Info },
};

export interface Status {
  kind: StatusKind;
  /** The state, always with a word. */
  label: string;
  /** What is cut when there is no room, «tarjeta sanitaria caducada». The full text is in the record. */
  detail?: string;
}

/** Read aloud as «Estado: en revisión». It never leaves its column: it is the detail that is cut. */
export function StatusChip({ kind, label, detail, className }: Status & { className?: string }) {
  const t = useTexts();
  const text = detail ? `${label} · ${detail}` : label;
  const { icon: Mark, className: mark } = MARKS[kind];
  return (
    <span data-slot="status-chip" className={cn(chip({ kind }), className)}>
      <Mark aria-hidden="true" strokeWidth={kind === "done" ? 3 : 2} className={cn("size-icon-md shrink-0", mark)} />
      <span aria-hidden="true" className={cn("min-w-0", detail && "truncate")}>
        {text}
      </span>
      <span className="sr-only">{t("common.status", { status: text })}</span>
    </span>
  );
}
