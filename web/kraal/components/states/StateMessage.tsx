import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

interface StateMessageProps {
  icon: LucideIcon;
  title: string;
  text: string;
  /** One, at most. */
  action?: React.ReactNode;
  /** `alert` interrupts whoever uses a screen reader; `status` waits. An empty list says nothing by itself. */
  role?: "alert" | "status";
  className?: string;
}

/** The one shape of «empty», «error» and «no connection»: an icon, what happens, and what to do about it. */
export function StateMessage({ icon: Icon, title, text, action, role, className }: StateMessageProps) {
  return (
    <div
      data-slot="state-message"
      role={role}
      className={cn("flex flex-col items-center gap-4 px-4 py-12 text-center", className)}
    >
      <span className="flex size-main items-center justify-center rounded-control bg-brand-soft text-ink">
        <Icon aria-hidden="true" strokeWidth={1.75} className="size-icon-lg" />
      </span>
      <div className="flex max-w-reading-max flex-col gap-2">
        <p className="text-heading">{title}</p>
        <p className="text-body text-ink-soft">{text}</p>
      </div>
      {action}
    </div>
  );
}
