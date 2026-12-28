import { cn } from "@/lib/cn";
import { initials } from "@/lib/initials";

/** Initials only, no photos. Decorative: the name is always next to it. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      data-slot="avatar"
      aria-hidden="true"
      className={cn(
        "inline-flex size-avatar shrink-0 items-center justify-center rounded-control bg-brand-soft text-initials text-ink group-data-[selected=true]/row:bg-brand group-data-[selected=true]/row:text-on-brand",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
