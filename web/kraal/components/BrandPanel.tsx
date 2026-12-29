import { cn } from "@/lib/cn";

interface BrandPanelProps {
  /** Its piece of the mosaic, always at the right and out of the way of the text. */
  ornament: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/**
 * The purple of mikraal, as in the families app. It says who somebody is, how the group is or that all is done: one in a
 * screen at most, and never with a form, a table or a decision inside.
 */
export function BrandPanel({ ornament, className, children }: BrandPanelProps) {
  return (
    <div data-slot="brand-panel" className={cn("@container relative overflow-hidden rounded-card bg-brand text-on-brand wrap-anywhere [&_:focus-visible]:outline-on-brand", className)}>
      {ornament}
      <div className="relative p-4">{children}</div>
    </div>
  );
}
