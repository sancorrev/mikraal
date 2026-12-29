"use client";

import { shortDate } from "@mikraal/common/formats";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { cn } from "@/lib/cn";
import { areaKey, errorKey } from "@/lib/i18n";
import { bellState } from "@/lib/pending";
import { isRequestArea, REQUEST_AREAS } from "@/lib/requests/areas";
import type { Resource } from "@/lib/resource";
import type { Summary } from "@/lib/workspace/types";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "../ui/popover";
import { useFrame } from "./FrameContext";

/** What is waiting for a decision of this person, by area: only names and numbers, never any content. */
export function PendingBell({ summary }: { summary: Resource<Summary> }) {
  const t = useTexts();
  const titleId = useId();
  const bell = bellState(summary);
  const name = bell.state === "some" ? t("bell.some", { count: bell.count }) : t(`bell.${bell.state}`);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={name}>
          <span aria-hidden="true" className="relative">
            <Bell strokeWidth={1.75} className="size-icon-md" />
            {bell.state === "some" && <span className="absolute top-0 right-0 size-2 rounded-full bg-attention-mark" />}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-labelledby={titleId}>
        <h2 id={titleId} className="mb-3 text-strong">
          {t("bell.title")}
        </h2>
        <PendingAreas summary={summary} />
      </PopoverContent>
    </Popover>
  );
}

function PendingAreas({ summary }: { summary: Resource<Summary> }) {
  const t = useTexts();
  const { timeZone } = useFrame().workspace.group;
  const locale = useTextsLocale();
  if (summary.status === "loading") return <p role="status">{t("common.loading")}</p>;
  if (summary.status === "failed") return <p>{t(errorKey(summary.problem))}</p>;
  const waiting = summary.data.areas.filter((area) => area.count > 0);
  return (
    <>
      {waiting.length > 0 && (
        <ul className="flex flex-col divide-y divide-line border-t border-line">
          {waiting.map((area) => (
            <li key={area.key}>
              <PendingArea
                href={isRequestArea(area.key) ? REQUEST_AREAS[area.key] : undefined}
                name={t(areaKey(area.key))}
                since={area.oldestSince ? t("bell.since", { date: shortDate(area.oldestSince, timeZone, locale) }) : undefined}
                count={area.count}
              />
            </li>
          ))}
        </ul>
      )}
      {!summary.data.complete && <p className="text-small">{t("bell.incomplete")}</p>}
      {summary.data.complete && waiting.length === 0 && <p>{t("bell.empty")}</p>}
    </>
  );
}

interface PendingAreaProps {
  /** Where it is attended. Without a screen yet, it is said that it cannot be done here. */
  href?: string;
  name: string;
  since?: string;
  count: number;
}

function PendingArea({ href, name, since, count }: PendingAreaProps) {
  const t = useTexts();
  const content = (
    <>
      <span className="flex flex-col">
        <span>{name}</span>
        {since && <span className="text-small text-ink-soft">{since}</span>}
        {!href && <span className="text-small text-ink-soft">{t("bell.elsewhere")}</span>}
      </span>
      <span className="text-strong tabular-nums">{count}</span>
    </>
  );
  const look = "flex min-h-control items-center justify-between gap-4 px-2 py-2";
  if (!href) return <div className={look}>{content}</div>;
  return (
    <PopoverClose asChild>
      <Link href={href} prefetch={false} className={cn(look, "transition-state hover:bg-muted focus-visible:-outline-offset-2")}>
        {content}
      </Link>
    </PopoverClose>
  );
}
