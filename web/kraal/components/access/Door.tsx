"use client";

/** The whole screen for whoever is not working yet: the logo, what happens and what can be done. No frame around it. */
export function Door({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-reading-max flex-col items-start justify-center gap-6 px-4 py-12">
      {/* The logo as it comes, never redrawn. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/mikraal-simbolo-morado.svg" alt="mikraal" className="size-main" />
      <div className="flex flex-col gap-3" role="status">
        <h1 className="text-title wrap-anywhere">{title}</h1>
        <p className="text-body text-ink-soft">{text}</p>
      </div>
      {children}
    </main>
  );
}
