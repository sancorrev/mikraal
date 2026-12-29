"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { useFrame } from "./FrameContext";
import { NavigationMenu } from "./NavigationMenu";
import { PendingBell } from "./PendingBell";

export interface TrailStep {
  label: string;
  href: string;
}

/** The one main action of the screen, in purple. Verb and object: «Pedir documento». */
export type MainAction = { label: string; icon?: LucideIcon } & ({ href: string } | { onSelect: () => void });

interface KraalPageProps {
  title: string;
  /** Where the page is, without the page itself: «Censo / Tropa». */
  trail?: readonly TrailStep[];
  /** A small label over the title: «Secretaría · Ronda 2026–27». */
  overline?: string;
  action?: MainAction;
  children: React.ReactNode;
}

/**
 * One bar with where the page is, its title, the bell and its main action, so that the content starts right under it.
 * Every page of the kraal is drawn with it, inside `KraalFrame`. With no room, the title goes in a line of its own.
 */
export function KraalPage({ title, trail = [], overline, action, children }: KraalPageProps) {
  const { summary } = useFrame();
  return (
    <>
      <header className="flex flex-wrap items-center gap-x-2 gap-y-2 px-4 pt-4 tablet:gap-x-4 tablet:px-6 desktop:min-h-bar desktop:border-b desktop:border-line desktop:py-2">
        <NavigationMenu className="desktop:hidden" />
        <div className="order-last flex w-full min-w-0 flex-col pt-2 desktop:order-none desktop:w-auto desktop:flex-1 desktop:pt-0">
          {overline && <p className="text-small text-ink-soft">{overline}</p>}
          <div className="flex min-w-0 flex-col desktop:flex-row desktop:flex-wrap desktop:items-baseline desktop:gap-x-2">
            {trail.length > 0 && <Trail steps={trail} current={title} />}
            <h1 className="min-w-0 text-title wrap-anywhere">{title}</h1>
          </div>
        </div>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          <PendingBell summary={summary} />
          {action && <MainActionButton action={action} />}
        </div>
      </header>
      <main id="content" tabIndex={-1} className="grow px-4 pt-6 pb-12 focus-visible:-outline-offset-2 tablet:px-6 desktop:pt-4">
        <div className="flex max-w-content-max flex-col gap-6 desktop:gap-4">{children}</div>
      </main>
    </>
  );
}

/** The way back. Where it shares the line with the title, the page itself is only said to screen readers. */
function Trail({ steps, current }: { steps: readonly TrailStep[]; current: string }) {
  const t = useTexts();
  return (
    <nav aria-label={t("nav.trail")} className="min-w-0">
      <ol className="flex flex-wrap items-center gap-x-2 text-small text-ink-soft wrap-anywhere">
        {steps.map((step) => (
          <li key={step.href} className="flex items-center gap-2">
            <Link href={step.href} className="inline-flex min-h-control-sm min-w-control-sm items-center underline-offset-4 hover:text-ink hover:underline">
              {step.label}
            </Link>
            <span aria-hidden="true">/</span>
          </li>
        ))}
        <li aria-current="page" className="text-ink desktop:sr-only">
          {current}
        </li>
      </ol>
    </nav>
  );
}

function MainActionButton({ action }: { action: MainAction }) {
  const { label, icon: Icon } = action;
  const content = (
    <>
      {Icon && <Icon aria-hidden="true" strokeWidth={1.75} className="size-icon-md compact:size-icon-sm" />}
      {label}
    </>
  );
  return "href" in action ? (
    <Button asChild variant="primary">
      <Link href={action.href}>{content}</Link>
    </Button>
  ) : (
    <Button variant="primary" onClick={action.onSelect}>
      {content}
    </Button>
  );
}
