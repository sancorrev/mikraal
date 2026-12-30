import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const buttonVariants = cva(
  "inline-flex max-w-full items-center justify-center gap-2 rounded-control border border-transparent text-center transition-state aria-disabled:cursor-default aria-disabled:border-transparent aria-disabled:bg-muted-strong aria-disabled:text-ink-soft [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        /** The main action: one per screen or decision, and the only one in purple. */
        primary: "bg-brand text-on-brand hover:bg-brand-strong",
        /** Everything else. */
        quiet: "border-line-strong bg-surface text-ink hover:bg-muted",
        /** What is repeated in every row or in the frame: it is only noticed when it is looked for. */
        ghost: "text-ink hover:bg-muted aria-disabled:bg-transparent",
      },
      size: {
        md: "min-h-control px-5 py-3 text-strong compact:px-3 compact:py-1",
        /** Inside a row, a notice or the bar of a selection. */
        sm: "min-h-control-sm px-4 py-2 text-small-strong compact:px-2 compact:py-1",
        /** The answers of a decision or a dialog. */
        lg: "min-h-main px-6 py-4 text-action compact:px-4 compact:py-1",
        /** The action of a door, as large as its headline asks for. */
        door: "min-h-door px-6 py-3 text-lead-strong",
        icon: "size-control shrink-0 p-0",
        "icon-sm": "size-control-sm shrink-0 p-0",
      },
    },
    defaultVariants: { variant: "quiet", size: "md" },
  },
);

export interface ButtonProps extends ComponentProps<"button">, VariantProps<typeof buttonVariants> {
  /** The child is the element that is drawn: a link that looks like a button. */
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild = false, type = "button", ...props }: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) return <Slot.Root data-slot="button" className={classes} {...props} />;
  return <button data-slot="button" type={type} className={classes} {...props} />;
}
