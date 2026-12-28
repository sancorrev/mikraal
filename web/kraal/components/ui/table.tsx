import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * A table that becomes a list of cards on a phone. Changing `display` takes the table's meaning away from screen
 * readers in some browsers, so every part says its role.
 */
export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <table
      data-slot="table"
      role="table"
      className={cn("block w-full border-separate border-spacing-x-0 border-spacing-y-1 text-left tablet:table tablet:table-fixed", className)}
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

/** Each row is a grey card, with no lines between them. The chosen one is lilac, where all the text is `ink`. */
export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      role="row"
      className={cn(
        "group/row relative block rounded-card in-data-[slot=table-body]:bg-muted data-[selected=true]:bg-brand-soft data-[selected=true]:[--ink-soft:var(--ink)] tablet:table-row tablet:in-data-[slot=table-body]:bg-transparent",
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
      className={cn("px-3 py-1 align-bottom text-label text-ink-soft", className)}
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
      className={cn("block px-3 py-1 wrap-anywhere tablet:table-cell tablet:bg-muted tablet:py-2 tablet:align-middle tablet:first:rounded-l-card tablet:last:rounded-r-card tablet:group-data-[selected=true]/row:bg-brand-soft", className)}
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
