export interface Fact {
  /** Only if two of them can have the same name. */
  id?: string;
  label: string;
  value: React.ReactNode;
}

/** Names and values, one under the other: nothing to compare and nothing to change. */
export function Facts({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 tablet:grid-cols-2">
      {facts.map(({ id, label, value }) => (
        <div key={id ?? label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-label text-ink-soft">{label}</dt>
          <dd className="wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
