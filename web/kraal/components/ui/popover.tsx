"use client";

import { Popover as PopoverPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverClose = PopoverPrimitive.Close;

/** Over the page: with a line and the shadow of what floats. */
export function PopoverContent({ className, ...props }: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align="end"
        sideOffset={8}
        collisionPadding={16}
        className={cn(
          "animate-appear z-50 max-h-(--radix-popover-content-available-height) w-max min-w-sidebar-width max-w-(--radix-popover-content-available-width) overflow-y-auto rounded-card border border-line bg-surface p-4 text-ink shadow-float",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
