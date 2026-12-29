import { CircleDashed } from "lucide-react";

/** Nobody has said anything about it. It never looks like a «no», nor like «everything is the same». */
export function Unanswered({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-ink-soft compact:gap-1">
      <CircleDashed aria-hidden="true" strokeWidth={2} className="size-icon-md shrink-0 compact:size-icon-sm" />
      {text}
    </span>
  );
}
