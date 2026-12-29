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

/** The top bar, the title and the content. Every page of the kraal is drawn with it, inside `KraalFrame`. */
export function KraalPage({ title, trail = [], overline, action, children }: KraalPageProps) {
  const { summary } = useFrame();
  return (
    <>
      <header className="px-4 pt-4 tablet:px-6 desktop:px-8">
        <div className="flex max-w-content-max flex-wrap items-center gap-2">
          <NavigationMenu className="desktop:hidden" />
          <Trail steps={trail} current={title} />
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <PendingBell summary={summary} />
            {action && <MainActionButton action={action} />}
          </div>
        </div>
      </header>
      <main
        id="content"
        tabIndex={-1}
        className="grow px-4 pt-6 pb-12 tablet:px-6 desktop:px-8"
      >
        <div className="flex max-w-content-max flex-col gap-6">
          <div className="flex flex-col gap-2">
            {overline && <p className="text-small-strong text-ink-soft">{overline}</p>}
            <h1 className="text-title wrap-anywhere">{title}</h1>
          </div>
          {children}
        </div>
      </main>
    </>
  );
}

/** On a narrow screen it goes in its own line, under the buttons. */
function Trail({ steps, current }: { steps: readonly TrailStep[]; current: string }) {
  const t = useTexts();
  return (
    <nav aria-label={t("nav.trail")} className="order-last w-full min-w-0 desktop:order-none desktop:w-auto desktop:shrink">
      <ol className="flex flex-wrap items-center gap-2 text-small wrap-anywhere">
        {steps.map((step) => (
          <li key={step.href} className="flex items-center gap-2 text-ink-soft">
            <Link href={step.href} className="inline-flex min-h-control min-w-control items-center underline underline-offset-4">
              {step.label}
            </Link>
            <span aria-hidden="true">/</span>
          </li>
        ))}
        <li aria-current="page">{current}</li>
      </ol>
    </nav>
  );
}

function MainActionButton({ action }: { action: MainAction }) {
  const { label, icon: Icon } = action;
  const content = (
    <>
      {Icon && <Icon aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />}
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
