"use client";

import { Logo } from "../Logo";
import { Mosaic } from "../mosaic/Mosaic";

/**
 * The whole screen for whoever is not working yet, with no frame around it: the logo, what happens in large type, what
 * can be done, and a band of the mosaic at the foot. What is inside takes the size of the text.
 */
export function Door({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col">
      <div className="flex flex-1 flex-col gap-8 px-4 py-6 tablet:px-16 tablet:py-12">
        <div>
          <Logo className="size-12" />
        </div>
        <div className="my-auto flex flex-col items-start gap-8 text-lead">
          <div className="flex flex-col gap-4 tablet:gap-6" role="status">
            <h1 className="max-w-[9em] text-display wrap-anywhere">{title}</h1>
            <p className="max-w-[37rem] text-ink-soft">{text}</p>
          </div>
          <div className="flex w-full max-w-[37rem] flex-col items-start gap-4">{children}</div>
        </div>
      </div>
      {/* On the widest screens it grows, for its tiles to reach from side to side. */}
      <Mosaic view="band" className="h-[max(var(--height-band),5vw)] shrink-0" />
    </main>
  );
}
