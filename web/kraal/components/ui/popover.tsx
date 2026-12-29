"use client";

import { Popover as PopoverPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverClose = PopoverPrimitive.Close;

/** Lilac: with no shadow, on grey or white it would be lost among what is under it. There, all the text is `ink`. */
export function PopoverContent({ className, ...props }: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align="end"
        sideOffset={8}
        collisionPadding={16}
        className={cn(
          "animate-appear z-50 max-h-(--radix-popover-content-available-height) w-max min-w-sidebar-width max-w-(--radix-popover-content-available-width) overflow-y-auto rounded-panel bg-brand-soft p-6 text-ink [--ink-soft:var(--ink)]",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
