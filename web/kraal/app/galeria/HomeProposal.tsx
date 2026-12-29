"use client";

import { shortDate } from "@mikraal/common/formats";
import { ChevronRight, FilePlus, ListChecks, Mail, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useFrame } from "@/components/frame/FrameContext";
import { KraalPage } from "@/components/frame/KraalPage";
import { Notice } from "@/components/Notice";
import { Section } from "@/components/Section";
import { LoadingState } from "@/components/states/LoadingState";
import { ResourceView } from "@/components/states/ResourceView";
import { useTexts, useTextsLocale } from "@/components/Texts";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { fullDate } from "@/lib/dates";
import { NEW_TYPE } from "@/lib/document-types/routes";
import { areaKey, errorKey } from "@/lib/i18n";
import { ROUTES } from "@/lib/navigation/routes";
import { periods } from "@/lib/periods";
import { NEW_PERIOD, periodHref } from "@/lib/periods/routes";
import type { Period } from "@/lib/periods/types";
import { isRequestArea, REQUEST_AREAS } from "@/lib/requests/areas";
import { useResource } from "@/lib/use-resource";
import { managesFamilies } from "@/lib/workspace/offers";
import type { Summary } from "@/lib/workspace/types";

/** Texts of the proposal. They go to the catalogues if it is approved. */
const TEXTS = {
  title: "Inicio",
  oldest: "La más antigua",
  waiting: "Esperan",
  review: "Revisión de datos",
  noReview: "No hay ninguna abierta.",
  shortcuts: "Accesos directos",
  search: "Buscar un educando",
  invite: "Invitar a una familia",
};

/** What waits for a decision, with what has waited the longest first, and the way to what is done most. */
export function HomeProposal() {
  const manages = managesFamilies(useFrame().workspace);
  return (
    <KraalPage title={TEXTS.title}>
      <div className="@container">
        <div className="grid items-start gap-5 desktop:gap-4 @min-[54rem]:grid-cols-[minmax(0,1fr)_18rem]">
          <Pending />
          <div className="flex min-w-0 flex-col gap-5 desktop:gap-4">
            {manages && <Reviews />}
            <Shortcuts manages={manages} />
          </div>
        </div>
      </div>
    </KraalPage>
  );
}

function Pending() {
  const t = useTexts();
  const { summary } = useFrame();
  return (
    <Section level={2} title={t("bell.title")}>
      {summary.status === "loading" && <LoadingState />}
      {summary.status === "failed" && <p>{t(errorKey(summary.problem))}</p>}
      {summary.status === "ready" && <Areas summary={summary.data} />}
    </Section>
  );
}

const COLUMNS = "grid grid-cols-[minmax(0,1fr)_auto_1.25rem] items-center gap-x-4 tablet:grid-cols-[minmax(0,1fr)_10rem_4rem_1.25rem]";

function Areas({ summary: { areas, complete } }: { summary: Summary }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const waiting = areas.filter(({ count }) => count > 0).sort((a, b) => (a.oldestSince ?? "").localeCompare(b.oldestSince ?? ""));
  return (
    <>
      {!complete && (
        <Notice tone="attention">
          <p>{t("bell.incomplete")}</p>
        </Notice>
      )}
      {complete && waiting.length === 0 && <p>{t("bell.empty")}</p>}
      {waiting.length > 0 && (
        <div className="-mx-4 border-t border-line">
          <div aria-hidden="true" className={cn(COLUMNS, "hidden px-4 py-2 text-label text-ink-soft tablet:grid")}>
            <span />
            <span>{TEXTS.oldest}</span>
            <span className="text-right">{TEXTS.waiting}</span>
          </div>
          <ul className="flex flex-col divide-y divide-line tablet:border-t tablet:border-line">
            {waiting.map(({ key, count, oldestSince }) => {
              const href = isRequestArea(key) ? REQUEST_AREAS[key] : undefined;
              const look = cn(COLUMNS, "min-h-row px-4 py-2");
              const content = (
                <>
                  <span className="flex min-w-0 flex-col wrap-anywhere">
                    <span className="text-strong">{t(areaKey(key))}</span>
                    {!href && <span className="text-small text-ink-soft">{t("bell.elsewhere")}</span>}
                    {oldestSince && <span className="text-small text-ink-soft tablet:hidden">{t("bell.since", { date: shortDate(oldestSince, timeZone, locale) })}</span>}
                  </span>
                  <span className="hidden text-ink-soft tablet:block">{oldestSince && shortDate(oldestSince, timeZone, locale)}</span>
                  <span className="text-right text-strong tabular-nums">{count}</span>
                </>
              );
              return (
                <li key={key}>
                  {href ? (
                    <Link href={href} prefetch={false} className={cn(look, "transition-state hover:bg-canvas focus-visible:-outline-offset-2")}>
                      {content}
                      <ChevronRight aria-hidden="true" strokeWidth={1.75} className="size-icon-sm text-ink-soft" />
                    </Link>
                  ) : (
                    <div className={look}>{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}

function Reviews() {
  const [all, reload] = useResource(periods.list);
  return (
    <Section level={2} title={TEXTS.review}>
      <ResourceView resource={all} onRetry={reload}>
        {(data) => {
          const current = data.find(({ open }) => open);
          return current ? <Review period={current} /> : <p className="text-ink-soft">{TEXTS.noReview}</p>;
        }}
      </ResourceView>
    </Section>
  );
}

function Review({ period: { id, deadline, responded, pending } }: { period: Period }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const total = responded + pending;
  return (
    <>
      <p>{t("periods.current", { date: fullDate(deadline, timeZone, locale), responded, total })}</p>
      <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-muted-strong">
        <div className="h-full bg-settled-ink" style={{ width: `${total && (responded / total) * 100}%` }} />
      </div>
      <Button asChild size="sm" className="self-start">
        <Link href={periodHref(id)}>{t("periods.seeWho")}</Link>
      </Button>
    </>
  );
}

function Shortcuts({ manages }: { manages: boolean }) {
  const t = useTexts();
  const { destinations } = useFrame();
  const shortcuts: { href: string; label: string; icon: LucideIcon; isOffered: boolean }[] = [
    { href: ROUTES.roster, label: TEXTS.search, icon: Search, isOffered: destinations.some(({ id }) => id === "roster") },
    { href: ROUTES.families, label: TEXTS.invite, icon: Mail, isOffered: manages },
    { href: NEW_PERIOD, label: t("periods.new"), icon: ListChecks, isOffered: manages },
    { href: NEW_TYPE, label: t("types.new"), icon: FilePlus, isOffered: manages },
  ];
  return (
    <Section level={2} title={TEXTS.shortcuts}>
      <ul className="-mx-2 -mb-2 flex flex-col">
        {shortcuts
          .filter(({ isOffered }) => isOffered)
          .map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link href={href} className="flex min-h-control items-center gap-3 rounded-control px-2 py-1 transition-state hover:bg-muted">
                <Icon aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0 text-ink-soft compact:size-icon-sm" />
                {label}
              </Link>
            </li>
          ))}
      </ul>
    </Section>
  );
}
