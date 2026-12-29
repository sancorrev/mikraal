import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** A panel: white on the page, told apart by a thin line. Never one inside another. */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card" className={cn("rounded-card border border-line bg-surface p-4 shadow-panel", className)} {...props} />;
}
