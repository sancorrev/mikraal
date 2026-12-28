import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * The field of the app: grey with its label inside, lilac while writing, and a ring of 2 when something is wrong.
 * The control goes inside, without a look of its own; the lilac and the caret show the focus, and with the keyboard
 * also the same ring as everything else.
 */
export function Field({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="field"
      className={cn(
        "group/field flex flex-col gap-1 corner bg-muted px-5 py-3 transition-state focus-within:bg-brand-soft has-aria-invalid:outline-2 has-aria-invalid:outline-focus has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus",
        className,
      )}
      {...props}
    />
  );
}

export function FieldLabel({ className, ...props }: ComponentProps<"label">) {
  return (
    <label
      data-slot="field-label"
      className={cn("text-label text-ink-soft group-focus-within/field:text-ink", className)}
      {...props}
    />
  );
}
