import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** What is filled in and its name, over it. */
export function Field({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="field" className={cn("flex min-w-0 flex-col gap-1", className)} {...props} />;
}

export function FieldLabel({ className, ...props }: ComponentProps<"label">) {
  return <label data-slot="field-label" className={cn("text-label text-ink", className)} {...props} />;
}

/** The look of everything that is written or chosen. Its border can be told from the page; with an error, it is warm. */
export const fieldLook =
  "block w-full rounded-control border border-control bg-surface px-3 text-field text-ink transition-state placeholder:text-ink-soft hover:border-ink focus-visible:outline-offset-0 aria-invalid:border-attention-ink aria-invalid:ring-1 aria-invalid:ring-attention-ink";
