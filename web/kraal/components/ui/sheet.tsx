"use client";

import { Dialog as SheetPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { DialogOverlay } from "./dialog";

export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetClose = SheetPrimitive.Close;
export const SheetTitle = SheetPrimitive.Title;

/** A panel from the left edge, for the navigation on narrow screens. It leaves some of the page in view. */
export function SheetContent({ className, ...props }: ComponentProps<typeof SheetPrimitive.Content>) {
  return (
    <SheetPrimitive.Portal>
      <DialogOverlay />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        aria-describedby={undefined}
        className={cn(
          "animate-appear fixed inset-y-0 left-0 z-50 w-5/6 max-w-reading-max overflow-y-auto bg-canvas shadow-float tablet:w-2/5",
          className,
        )}
        {...props}
      />
    </SheetPrimitive.Portal>
  );
}
