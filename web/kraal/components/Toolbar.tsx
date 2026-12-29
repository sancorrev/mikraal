/** Search and filters, in one line over what they change. With no room, they go under one another. */
export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div data-slot="toolbar" className="flex flex-col gap-4 compact:flex-row compact:flex-wrap compact:items-center compact:gap-x-3 compact:gap-y-2">{children}</div>;
}

/** Between two groups of filters: only where they share a line. */
export function ToolbarDivider() {
  return <span aria-hidden="true" className="hidden h-5 w-px bg-line-strong compact:block" />;
}
