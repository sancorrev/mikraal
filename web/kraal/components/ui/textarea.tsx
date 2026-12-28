import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** Drawn by `Field`, which holds its label, its colour and its ring. */
export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "block w-full bg-transparent text-body text-ink outline-none",
        className,
      )}
      {...props}
    />
  );
}
