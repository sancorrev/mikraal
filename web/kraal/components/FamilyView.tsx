import type { LucideIcon } from "lucide-react";
import { useId } from "react";

interface FamilyViewProps {
  icon: LucideIcon;
  /** «Cómo lo lee la familia». */
  title: string;
  /** Straight under the title of the page, or inside a panel that has its own. */
  level?: 2 | 3;
  children: React.ReactNode;
}

/** What a family gets of what is being written or changed here. What they see goes inside `FamilyFrame`. */
export function FamilyView({ icon: Icon, title, level = 2, children }: FamilyViewProps) {
  const id = useId();
  const Heading = `h${level}` as const;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 compact:gap-3">
      <Heading id={id} className="flex items-center gap-2 text-strong">
        <Icon aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0 text-ink-soft compact:size-icon-sm" />
        {title}
      </Heading>
      {children}
    </section>
  );
}

/** Their side: set apart by a frame, so that nobody takes it for something of this page. */
export function FamilyFrame({ top, children }: { /** From side to side, before the rest. */ top?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-card border border-line-strong bg-canvas wrap-anywhere">
      {top}
      <div className="flex flex-col gap-3 p-4">{children}</div>
    </div>
  );
}
