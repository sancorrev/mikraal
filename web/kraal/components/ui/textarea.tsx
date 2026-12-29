import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { fieldLook } from "./field";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea data-slot="textarea" className={cn(fieldLook, "py-2", className)} {...props} />;
}
