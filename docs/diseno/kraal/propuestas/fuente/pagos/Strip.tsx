import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Card } from "../ui/card";
import { cn } from "@/lib/cn";

export interface Figure {
  label: string;
  value: string;
  note: string;
  href?: string;
  asks?: boolean;
}

/** How the money goes, in one strip. What waits for somebody is also the way to it. */
export function Strip({ figures }: { figures: readonly Figure[] }) {
  return (
    <Card className="overflow-hidden p-0">
      <ul className="-ml-px grid grid-cols-[repeat(auto-fit,minmax(min(9.5rem,100%),1fr))]">
        {figures.map(({ label, value, note, href, asks }) => (
          <li key={label} className="relative -mt-px flex flex-col border-t border-l border-line px-4 py-3">
            <span className="flex items-center justify-between gap-2 text-label text-ink-soft">
              {href ? (
                <Link href={href} className="after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-focus">
                  {label}
                </Link>
              ) : (
                label
              )}
              {href && <ChevronRight aria-hidden="true" strokeWidth={1.75} className="size-icon-sm shrink-0" />}
            </span>
            <span className="text-heading tabular-nums">{value}</span>
            <span className={cn("text-small", asks ? "text-attention-ink" : "text-ink-soft")}>{note}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
