"use client";

import { Logo } from "../Logo";
import { Mosaic } from "../mosaic/Mosaic";

/**
 * The whole screen for whoever is not working yet: the logo, what happens and what can be done, next to the mosaic. No
 * frame around it. On a phone the mosaic is at the foot; with text so big that both do not fit, there is only the text.
 */
export function Door({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <main className="@container flex min-h-dvh flex-col">
      <div className="flex flex-1 flex-col justify-between @min-[48rem]:flex-row">
        <div className="mx-auto flex w-full max-w-reading-max flex-1 flex-col items-start justify-center gap-6 px-4 py-12 @min-[48rem]:max-w-[34rem] @min-[48rem]:px-8">
          <Logo className="size-main" />
          <div className="flex flex-col gap-3" role="status">
            <h1 className="text-title wrap-anywhere">{title}</h1>
            <p className="text-body text-ink-soft">{text}</p>
          </div>
          {children}
        </div>
        {/* Four tiles by five: as tall as the screen, and never more than half of it. */}
        <Mosaic view="staircase" className="sticky top-0 hidden h-dvh w-[min(80dvh,50vw)] shrink-0 @min-[48rem]:block" />
        <Mosaic view="strip" className="aspect-[2/1] w-full tablet:hidden" />
      </div>
    </main>
  );
}
