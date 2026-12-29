import { cn } from "@/lib/cn";
import { Card } from "./ui/card";

/** Some fields of a form that belong together. On a phone there is no panel: the fields take the whole width. */
export function FormPanel({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <Card className={cn("flex min-w-0 flex-col gap-6 max-tablet:border-0 max-tablet:bg-transparent max-tablet:p-0 max-tablet:shadow-none compact:gap-5", className)}>
      {children}
    </Card>
  );
}
