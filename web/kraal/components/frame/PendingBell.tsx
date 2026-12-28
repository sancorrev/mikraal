"use client";

import { shortDate } from "@mikraal/common/formats";
import { Bell } from "lucide-react";
import { useId } from "react";
import { areaKey, errorKey } from "@/lib/i18n";
import { bellState } from "@/lib/pending";
import type { Resource } from "@/lib/resource";
import { deviceTimeZone } from "@/lib/time-zone";
import type { Summary } from "@/lib/workspace/types";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";

/** What is waiting for a decision of this person, by area: only names and numbers, never any content. */
export function PendingBell({ summary }: { summary: Resource<Summary> }) {
  const t = useTexts();
  const titleId = useId();
  const bell = bellState(summary);
  const name = bell.state === "some" ? t("bell.some", { count: bell.count }) : t(`bell.${bell.state}`);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="icon" aria-label={name} className="relative">
          <Bell aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
          {bell.state === "some" && (
            <span aria-hidden="true" className="absolute top-2 right-2 size-2 rounded-full bg-brand" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-labelledby={titleId}>
        <h2 id={titleId} className="mb-4 text-heading">
          {t("bell.title")}
        </h2>
        <PendingAreas summary={summary} />
      </PopoverContent>
    </Popover>
  );
}

function PendingAreas({ summary }: { summary: Resource<Summary> }) {
  const t = useTexts();
  const locale = useTextsLocale();
  if (summary.status === "loading") return <p role="status">{t("common.loading")}</p>;
  if (summary.status === "failed") return <p>{t(errorKey(summary.problem))}</p>;
  const waiting = summary.data.areas.filter((area) => area.count > 0);
  return (
    <>
      {waiting.length > 0 && (
        <ul className="flex flex-col gap-3">
          {waiting.map((area) => (
            <li key={area.key} className="flex items-baseline justify-between gap-4">
              <span className="flex flex-col">
                <span className="text-strong">{t(areaKey(area.key))}</span>
                {area.oldestSince && (
                  <span className="text-small text-ink-soft">
                    {t("bell.since", { date: shortDate(area.oldestSince, deviceTimeZone(), locale) })}
                  </span>
                )}
              </span>
              <span className="text-strong tabular-nums">{area.count}</span>
            </li>
          ))}
        </ul>
      )}
      {!summary.data.complete && <p className="text-small">{t("bell.incomplete")}</p>}
      {summary.data.complete && waiting.length === 0 && <p>{t("bell.empty")}</p>}
    </>
  );
}
