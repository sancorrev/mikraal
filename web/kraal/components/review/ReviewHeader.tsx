/** What is being reviewed, in purple like the person's card in the app. The feather leaves room for the text. */
export function ReviewHeader({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <header className="relative overflow-hidden rounded-card bg-brand p-6 text-on-brand">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/pluma.svg"
        alt=""
        className="pointer-events-none absolute top-0 right-4 hidden h-5/3 max-w-none -translate-y-1/5 -rotate-24 tablet:block"
      />
      <div className="relative flex flex-col gap-2 tablet:w-3/4">
        <h2 className="text-heading wrap-anywhere">{title}</h2>
        <p className="text-small">{children}</p>
      </div>
    </header>
  );
}
