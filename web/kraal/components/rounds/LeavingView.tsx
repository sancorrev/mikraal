"use client";

import Link from "next/link";
import { shortDay } from "@/lib/activities/days";
import { withdrawalHref } from "@/lib/rights-requests/routes";
import { countOf, followed, lastThing, RENEWAL_STATUSES, statusLabel } from "@/lib/rounds/describe";
import type { Tracking } from "@/lib/rounds/types";
import { Facts } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { PageLayout } from "../PageLayout";
import { Section } from "../Section";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";

/** What the secretary sees of a renewal: how it goes in figures, and only who does not go on, to handle it. */
export function LeavingView({ tracking }: { tracking: Tracking }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const counts = countOf(tracking.totals);
  const leaving = followed(tracking).filter(({ status }) => status === "not_continuing");
  return (
    <PageLayout
      summary={
        <Section level={2} title={t("renewal.how")}>
          <Facts
            size="lines"
            facts={[
              ...[...RENEWAL_STATUSES].reverse()
                .filter((one) => one !== "withdrawn" || counts.withdrawn > 0)
                .map((one) => ({ label: t(statusLabel(one)), value: String(counts[one]) })),
              { label: t("renewal.term"), value: t("rounds.dates.until", { date: shortDay(tracking.renewalDeadline, locale) }) },
            ]}
          />
        </Section>
      }
    >
      <Section
        level={2}
        title={t("renewal.status.not_continuing")}
        note={leaving.length > 0 ? t(leaving.length === 1 ? "renewal.leaving.one" : "renewal.leaving.many", { count: leaving.length }) : undefined}
      >
        <p>{t(leaving.length > 0 ? "renewal.leaving.text" : "renewal.leaving.nobody")}</p>
        {leaving.length > 0 && (
          <ul className="flex flex-col divide-y divide-line border-t border-line">
            {leaving.map((one) => (
              <li key={one.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 last:pb-0">
                <span className="min-w-0 flex-1 basis-[12rem]">
                  <span className="block text-strong">{one.name} {one.surnames}</span>
                  <span className="block text-small text-ink-soft">{[one.from?.name, lastThing(t, one, timeZone, locale)].filter(Boolean).join(". ")}</span>
                </span>
                <Button asChild size="sm" variant="ghost">
                  <Link href={withdrawalHref(one.id)} aria-label={t("renewal.leaving.handle.of", { name: `${one.name} ${one.surnames}` })}>
                    {t("renewal.leaving.handle")}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </PageLayout>
  );
}
