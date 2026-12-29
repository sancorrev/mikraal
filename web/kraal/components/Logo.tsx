/** The mark of mikraal as it comes, never redrawn: on a dark background its tones are lighter. */
export function Logo({ className }: { className?: string }) {
  return (
    <picture className="contents">
      <source media="(prefers-color-scheme: dark)" srcSet="/brand/mikraal-simbolo-negativo.svg" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/mikraal-simbolo-morado.svg" alt="mikraal" className={className} />
    </picture>
  );
}
