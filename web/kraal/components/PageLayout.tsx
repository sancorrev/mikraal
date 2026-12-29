import { cn } from "@/lib/cn";

interface PageLayoutProps {
  /** What to know before going on, if there is anything: how it is, until when, what it is for. */
  summary?: React.ReactNode;
  /** What can be done with the whole of it. */
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * What is worked with on the left and, in a column on the right, the summary and what can be done. Without room for both,
 * one under another, in the order it is read.
 */
export function PageLayout({ summary, actions, children }: PageLayoutProps) {
  return (
    <div className="@container">
      <div className="flex flex-col gap-5 desktop:gap-4 @min-[54rem]:grid @min-[54rem]:grid-cols-[minmax(0,1fr)_18rem] @min-[54rem]:grid-rows-[auto_1fr] @min-[54rem]:items-start">
        {summary && <div className="flex min-w-0 flex-col gap-5 desktop:gap-4 @min-[54rem]:col-start-2 @min-[54rem]:row-start-1">{summary}</div>}
        <div className="flex min-w-0 flex-col gap-5 desktop:gap-4 @min-[54rem]:col-start-1 @min-[54rem]:row-span-2 @min-[54rem]:row-start-1">{children}</div>
        {actions && <div className={cn("flex min-w-0 flex-col gap-3 @min-[54rem]:col-start-2", summary ? "@min-[54rem]:row-start-2" : "@min-[54rem]:row-start-1")}>{actions}</div>}
      </div>
    </div>
  );
}
