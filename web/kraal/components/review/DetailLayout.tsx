import { cn } from "@/lib/cn";

interface DetailLayoutProps {
  /** Missing when it is already over it. */
  header?: React.ReactNode;
  /** What to know before reading it, if there is anything. */
  state?: React.ReactNode;
  /** The answers, or how it ended. */
  actions: React.ReactNode;
  children: React.ReactNode;
}

/**
 * What is being reviewed on the left; how it is and the answers in a column on the right, always in view. Without room
 * for both, everything goes one under another, in the order it is read: what to know, what was sent and the answers.
 */
export function DetailLayout({ header, state, actions, children }: DetailLayoutProps) {
  return (
    <div className="@container flex flex-col gap-5 desktop:gap-4">
      {header}
      <div className="flex flex-col gap-5 @min-[38rem]:grid @min-[38rem]:grid-cols-[minmax(0,1fr)_14rem] @min-[38rem]:grid-rows-[auto_1fr] @min-[38rem]:gap-x-5 @min-[38rem]:gap-y-4">
        {state && <div className="@min-[38rem]:col-start-2 @min-[38rem]:row-start-1">{state}</div>}
        <div className="flex min-w-0 flex-col gap-5 @min-[38rem]:col-start-1 @min-[38rem]:row-span-2 @min-[38rem]:row-start-1 @min-[38rem]:gap-4">{children}</div>
        <div className={cn("@min-[38rem]:col-start-2", state ? "@min-[38rem]:row-start-2" : "@min-[38rem]:row-start-1")}>{actions}</div>
      </div>
    </div>
  );
}
