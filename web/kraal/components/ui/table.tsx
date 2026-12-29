import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * One surface with a line between rows. On a phone each row is a list of its values. Changing `display` takes the
 * table's meaning away from screen readers in some browsers, so every part says its role.
 */
export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <table
      data-slot="table"
      role="table"
      className={cn("block w-full border-collapse text-left tablet:table tablet:table-fixed", className)}
      {...props}
    />
  );
}

/** On a phone it is only for screen readers: each cell shows its own label. */
export function TableHeader({ className, ...props }: ComponentProps<"thead">) {
  return <thead data-slot="table-header" role="rowgroup" className={cn("sr-only tablet:not-sr-only tablet:table-header-group", className)} {...props} />;
}

export function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" role="rowgroup" className={cn("block tablet:table-row-group", className)} {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      role="row"
      className={cn(
        "relative block transition-state in-data-[slot=table-body]:border-t in-data-[slot=table-body]:border-line in-data-[slot=table-body]:first:border-t-0 tablet:table-row tablet:in-data-[slot=table-body]:first:border-t tablet:in-data-[slot=table-body]:hover:bg-canvas data-[selected=true]:bg-brand-soft tablet:in-data-[slot=table-body]:data-[selected=true]:bg-brand-soft",
        className,
      )}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      role="columnheader"
      scope="col"
      className={cn("h-control px-3 py-1 align-middle text-label text-ink-soft", className)}
      {...props}
    />
  );
}

/** `label` is the column's name, in view only on a phone; screen readers already get it from the header. */
export function TableCell({ className, label, children, ...props }: ComponentProps<"td"> & { label?: string }) {
  return (
    <td
      data-slot="table-cell"
      role="cell"
      className={cn("block px-3 py-1 wrap-anywhere tablet:table-cell tablet:h-row tablet:align-middle", className)}
      {...props}
    >
      {label && (
        <span aria-hidden="true" className="block text-label text-ink-soft tablet:hidden">
          {label}
        </span>
      )}
      {children}
    </td>
  );
}
