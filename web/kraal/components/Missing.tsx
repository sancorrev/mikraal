"use client";

import { CircleAlert } from "lucide-react";

/** What is missing in a field, next to it. The field points to it with `aria-describedby`. */
export function Missing({ id, text }: { id?: string; text: string | undefined }) {
  if (!text) return null;
  return (
    <p id={id} role="alert" className="flex items-center gap-2 text-small">
      <CircleAlert aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
      {text}
    </p>
  );
}
