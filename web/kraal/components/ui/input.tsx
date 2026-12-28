import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** Drawn by `Field`, which holds its label, its colour and its ring. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      data-slot="input"
      className={cn("block w-full bg-transparent text-body text-ink outline-none", className)}
      {...props}
    />
  );
}
