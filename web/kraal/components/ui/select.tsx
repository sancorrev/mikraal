import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { fieldLook } from "./field";

/** The browser's own list: on a phone it is the one each person knows. */
export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select data-slot="select" className={cn(fieldLook, "min-h-control py-1", className)} {...props} />;
}
