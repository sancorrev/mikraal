import { useId } from "react";
import { Card } from "./ui/card";

interface SectionProps {
  title: string;
  /** Straight under the title of the page, or inside a detail that has its own. */
  level?: 2 | 3;
  children: React.ReactNode;
}

/** A block of a page or of a detail, with its own heading. */
export function Section({ title, level = 3, children }: SectionProps) {
  const id = useId();
  const Heading = `h${level}` as const;
  return (
    <section aria-labelledby={id}>
      <Card className="flex flex-col gap-4">
        <Heading id={id} className="text-strong">
          {title}
        </Heading>
        {children}
      </Card>
    </section>
  );
}
