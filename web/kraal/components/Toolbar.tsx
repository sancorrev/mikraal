/** Search and filters, in one line over what they change. With no room, they go on in the next one. */
export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div data-slot="toolbar" className="flex flex-wrap items-center gap-2 empty:hidden">{children}</div>;
}

/** Between where one is and the filters of what is there: only where they share a line, and if there is any. */
export function ToolbarDivider() {
  return <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-line-strong last:hidden compact:not-last:block" />;
}
