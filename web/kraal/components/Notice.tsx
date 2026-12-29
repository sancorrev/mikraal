import { CircleAlert, CircleCheck, Info, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * - `attention`: asks for something from whoever is looking.
 * - `settled`: something has just been done, or needs nothing else.
 * - `neutral`: to know, or in someone else's hands.
 */
export type NoticeTone = "attention" | "settled" | "neutral";

const TONES: Readonly<Record<NoticeTone, { icon: LucideIcon; strip: string; mark: string }>> = {
  attention: { icon: CircleAlert, strip: "bg-attention", mark: "text-attention-ink" },
  settled: { icon: CircleCheck, strip: "bg-settled", mark: "text-settled-ink" },
  neutral: { icon: Info, strip: "border-line bg-surface", mark: "text-ink-soft" },
};

interface NoticeProps {
  tone?: NoticeTone;
  /** What can be done about it, inside the strip: one small button. */
  action?: React.ReactNode;
  role?: "alert" | "status";
  children: React.ReactNode;
}

/** A strip with something to know, and what can be done about it at its end. */
export function Notice({ tone = "neutral", action, role, children }: NoticeProps) {
  const { icon: Icon, strip, mark } = TONES[tone];
  return (
    <div role={role} data-slot="notice" className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-transparent px-4 py-3 compact:px-3 compact:py-1", strip)}>
      <div className="flex min-h-control-sm min-w-0 flex-1 basis-sidebar-width items-start gap-3 compact:gap-2 compact:py-1">
        <Icon aria-hidden="true" strokeWidth={2} className={cn("h-lh w-icon-md shrink-0 compact:w-icon-sm", mark)} />
        <div className="flex min-w-0 flex-col gap-1 wrap-anywhere">{children}</div>
      </div>
      {action}
    </div>
  );
}
