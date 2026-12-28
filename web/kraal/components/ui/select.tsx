import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** The browser's own list: on a phone it is the one each person knows. Drawn by `Field`. */
export function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      data-slot="select"
      className={cn("block min-h-6 w-full bg-transparent text-body text-ink outline-none [&_option]:bg-surface [&_option]:text-ink", className)}
      {...props}
    />
  );
}
