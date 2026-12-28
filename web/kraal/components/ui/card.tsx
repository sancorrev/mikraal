import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** Told apart by its colour, never by a border or a shadow. */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn("rounded-card bg-muted p-4 tablet:p-6", className)}
      {...props}
    />
  );
}
