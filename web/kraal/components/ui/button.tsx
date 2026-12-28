import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const buttonVariants = cva(
  "pressable inline-flex max-w-full items-center justify-center gap-2 corner text-center transition-state aria-disabled:cursor-default aria-disabled:bg-muted-strong aria-disabled:text-ink-soft [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        /** The main action: one per screen or decision. */
        primary: "bg-brand text-on-brand",
        secondary: "bg-brand-soft text-ink",
        quiet: "bg-muted text-ink hover:bg-muted-strong",
        ghost: "text-ink hover:bg-muted-strong",
        /** On `muted` or `brand`, where the quiet one would not be seen. */
        plain: "bg-surface text-ink",
      },
      size: {
        md: "min-h-control px-5 py-3 text-strong",
        /** The answers of a decision or a dialog. */
        lg: "min-h-main px-6 py-4 text-action",
        /** Square, with its four corners alike. */
        icon: "size-control shrink-0 rounded-control p-0",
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
