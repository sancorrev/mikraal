import { cn } from "@/lib/cn";
import { initials } from "@/lib/initials";

/** Initials only, no photos. Decorative: the name is always next to it. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      data-slot="avatar"
      aria-hidden="true"
      className={cn("inline-flex size-avatar shrink-0 items-center justify-center rounded-full bg-muted-strong text-initials text-ink", className)}
    >
      {initials(name)}
    </span>
  );
}
