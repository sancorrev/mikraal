import { useId } from "react";
import { Card } from "./ui/card";

/** A block of a detail, with its own heading. */
export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <Card className="flex flex-col gap-4">
        <h3 id={id} className="text-strong">
          {title}
        </h3>
        {children}
      </Card>
    </section>
  );
}
