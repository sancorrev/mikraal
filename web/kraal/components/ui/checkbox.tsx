"use client";

import { Check, Minus } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** The box is small, the area that can be pressed is not: it takes the height of a compact control. */
export function Checkbox({ className, checked, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      checked={checked}
      className={cn("group/checkbox inline-flex size-control items-center justify-center rounded-control", className)}
      {...props}
    >
      <span className="flex size-6 items-center justify-center corner bg-control text-on-brand transition-state group-data-[state=checked]/checkbox:bg-brand group-data-[state=indeterminate]/checkbox:bg-brand">
        <CheckboxPrimitive.Indicator>
          {checked === "indeterminate" ? <Minus className="size-icon-sm" /> : <Check className="size-icon-sm" />}
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  );
}
