export interface Fact {
  /** Only if two of them can have the same name. */
  id?: string;
  label: string;
  value: React.ReactNode;
}

/** Names and values: nothing to compare and nothing to change. As many columns as fit, all alike. */
export function Facts({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fill,minmax(min(13rem,100%),1fr))] gap-x-6 gap-y-4 compact:gap-y-3">
      {facts.map(({ id, label, value }) => (
        <div key={id ?? label} className="flex min-w-0 flex-col gap-1 compact:gap-0">
          <dt className="text-label text-ink-soft">{label}</dt>
          <dd className="wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
