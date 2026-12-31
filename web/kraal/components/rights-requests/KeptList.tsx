"use client";

import { keptOf } from "@/lib/rights-requests/describe";
import type { WithdrawalSummary } from "@/lib/rights-requests/types";
import { Section } from "../Section";
import { useTexts, useTextsLocale } from "../Texts";

/** What happens to each thing. Those with the same end go together: only what changes with what was asked stands out. */
export function KeptList({ summary, erases, level }: { summary: Pick<WithdrawalSummary, "keeps" | "draft">; erases: boolean; level?: 2 }) {
  const t = useTexts();
  const locale = useTextsLocale();
  return (
    <Section level={level} title={t(erases ? "kept.title.erases" : "kept.title")} note={summary.draft ? t("kept.draft") : undefined}>
      <ul className="flex flex-col divide-y divide-line">
        {keptOf(t, summary.keeps, locale).map(({ what, until, isErasable }) => (
          <li key={what} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 first:pt-0 last:pb-0">
            <span>{what}</span>
            {erases && isErasable ? <span className="text-small-strong">{t("kept.erased")}</span> : <span className="text-small text-ink-soft tabular-nums">{t("kept.until", { date: until })}</span>}
          </li>
        ))}
      </ul>
    </Section>
  );
}
