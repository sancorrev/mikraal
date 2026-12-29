"use client";

import { ClipboardCheck } from "lucide-react";
import Link from "next/link";
import { fullDate } from "@/lib/dates";
import { ROUTES } from "@/lib/navigation/routes";
import { periods } from "@/lib/periods";
import { NEW_PERIOD, periodHref } from "@/lib/periods/routes";
import type { Period } from "@/lib/periods/types";
import { useResource } from "@/lib/use-resource";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { PeriodStatus, sectionNames } from "./PeriodStatus";

/** The reviews that have been asked for, the newest first. */
export function PeriodsPage() {
  const t = useTexts();
  const [all, reload] = useResource(periods.list);
  return (
    <KraalPage
      title={t("periods.title")}
      trail={[{ label: t("nav.roster"), href: ROUTES.roster }]}
      // Whoever cannot ask for the list cannot ask for a review either.
      action={all.status === "ready" ? { label: t("periods.new"), href: NEW_PERIOD } : undefined}
    >
      <ResourceView
        resource={all}
        onRetry={reload}
        empty={{
          when: (list) => list.length === 0,
          show: (
            <Card>
              <StateMessage icon={ClipboardCheck} title={t("periods.empty.title")} text={t("periods.empty.text")} />
            </Card>
          ),
        }}
      >
        {(list) => (
          <ul className="flex max-w-reading-max flex-col gap-4">
            {list.map((period) => (
              <PeriodCard key={period.id} period={period} />
            ))}
          </ul>
        )}
      </ResourceView>
    </KraalPage>
  );
}

function PeriodCard({ period }: { period: Period }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const date = fullDate(period.openedAt, timeZone, locale);
  const by = period.openedBy;
  const name = sectionNames(t, period);
  return (
    <li>
      <Card className="flex flex-col items-start gap-4">
        <div className="flex flex-col">
          <h2 className="text-strong">{name}</h2>
          <p className="text-small text-ink-soft">
            {by ? t("periods.openedBy", { person: `${by.name} ${by.surnames}`, date }) : t("periods.openedOn", { date })}
          </p>
        </div>
        <PeriodStatus period={period} />
        <Button asChild variant="plain">
          <Link href={periodHref(period.id)} aria-label={t("periods.seeOne", { period: `${name}, ${date}` })}>
            {t("periods.seeWho")}
          </Link>
        </Button>
      </Card>
    </li>
  );
}
