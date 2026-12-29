/** What is being reviewed, and who sent it and when. */
export function ReviewHeader({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-1 wrap-anywhere">
      <h2 className="text-heading">{title}</h2>
      <p className="text-small text-ink-soft">{children}</p>
    </header>
  );
}
