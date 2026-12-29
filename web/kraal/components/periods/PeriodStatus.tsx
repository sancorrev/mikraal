"use client";

import { cn } from "@/lib/cn";
import { fullDate } from "@/lib/dates";
import type { Period } from "@/lib/periods/types";
import { useFrame } from "../frame/FrameContext";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";

/** Which sections it is for, as they are read. */
export const sectionNames = (t: ReturnType<typeof useTexts>, { sections }: Pick<Period, "sections">) =>
  sections.map(({ name }) => name).join(", ") || t("periods.everySection");

/** Whether it is still open, until when and how many have answered. In a list, all of it in one line if it fits. */
export function PeriodStatus({ period, isRow = false }: { period: Period; isRow?: boolean }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const day = (value: string) => ({ date: fullDate(value, timeZone, locale) });
  const until = period.open
    ? t("periods.until", day(period.deadline))
    : period.closedAt
      ? t("periods.closedOn", day(period.closedAt))
      : t("periods.ended", day(period.deadline));
  return (
    <div className={cn("flex flex-col items-start gap-1", isRow && "tablet:flex-row tablet:flex-wrap tablet:items-center tablet:gap-x-5")}>
      <StatusChip kind={period.open ? "neutral" : "done"} label={t(period.open ? "periods.open" : "periods.closed")} />
      <p>{until}</p>
      <p>{t("periods.answers", { responded: period.responded, total: period.responded + period.pending })}</p>
    </div>
  );
}
