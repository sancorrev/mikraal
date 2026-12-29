import { useId } from "react";
import { cn } from "@/lib/cn";
import { Card } from "./ui/card";

interface SectionProps {
  title: string;
  /** Straight under the title of the page, or inside a detail that has its own. */
  level?: 2 | 3;
  /** How it is, at the other end of the title: «1 de 2 al día». */
  note?: string;
  className?: string;
  children: React.ReactNode;
}

/** A block with its own heading. On a page it is a panel; in a detail, which already is one, a line goes before it. */
export function Section({ title, level = 3, note, className, children }: SectionProps) {
  const id = useId();
  const Heading = `h${level}` as const;
  const Block = level === 2 ? Card : "div";
  return (
    <section aria-labelledby={id} className={className}>
      <Block className={cn("flex flex-col gap-4 compact:gap-3", level === 3 && "border-t border-line pt-4")}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <Heading id={id} className="text-strong">
            {title}
          </Heading>
          {note && <p className="text-small text-ink-soft tabular-nums">{note}</p>}
        </div>
        {children}
      </Block>
    </section>
  );
}
