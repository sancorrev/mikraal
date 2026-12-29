"use client";

import { Check, Minus } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** The box is small, the area that can be pressed is not: it takes the height of a control. */
export function Checkbox({ className, checked, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      checked={checked}
      className={cn("group/checkbox inline-flex size-control items-center justify-center rounded-control", className)}
      {...props}
    >
      <span className="flex size-6 items-center justify-center rounded-control border border-control bg-surface text-on-brand transition-state group-hover/checkbox:border-ink group-aria-invalid/checkbox:border-attention-ink group-data-[state=checked]/checkbox:border-brand group-data-[state=checked]/checkbox:bg-brand group-data-[state=indeterminate]/checkbox:border-brand group-data-[state=indeterminate]/checkbox:bg-brand compact:size-4">
        <CheckboxPrimitive.Indicator>
          {checked === "indeterminate" ? <Minus strokeWidth={3} className="size-icon-sm compact:size-3" /> : <Check strokeWidth={3} className="size-icon-sm compact:size-3" />}
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  );
}
