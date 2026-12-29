import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { fieldLook } from "./field";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input data-slot="input" className={cn(fieldLook, "min-h-control", className)} {...props} />;
}
