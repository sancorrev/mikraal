"use client";

import { CircleCheck } from "lucide-react";

/** What has just been done. It is always there, so that screen readers notice when it is filled. */
export function DoneNotice({ text }: { text: string | undefined }) {
  return (
    <div role="status" className="empty:hidden">
      {text && (
        <p className="flex items-start gap-3 rounded-card bg-brand-soft p-4">
          <CircleCheck aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
          {text}
        </p>
      )}
    </div>
  );
}
