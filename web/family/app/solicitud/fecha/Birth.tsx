"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatDate, parseDate, roundStartYear, sectionFor, type DateParts } from "@mikraal/common/enrollment";
import type { MessageKey } from "@mikraal/common/i18n";
import { DateWheel } from "@/components/DateWheel";
import { useLocale, useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, Feather, Headline, Notice } from "@/components/ui";
import { monthName } from "@/lib/dates";
import { applicationError, STEPS, useApplication } from "@/lib/enrollment/useApplication";
import { useStepNav } from "@/lib/step-nav";
import { FROM_REVIEW } from "../nombre/Name";
import { StepAction, StepTop } from "../parts";
import s from "../application.module.css";

/**
 * 10 · ¿Cuándo nació…? Step 3. Below, the section that is due this round, from the group's sections and
 * ages by birth year; if none fits, the application goes to the waiting list. The server decides on sending.
 */
export function Birth() {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const fromReview = useSearchParams().get("volver") === "revisar";
  const { local, update, saveOnServer, failed, retry } = useApplication(STEPS.birth);
  const [date, setDate] = useState<DateParts>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const months = useCallback((m: number, width?: "long" | "short") => monthName(locale, m, width), [locale]);

  const thisYear = new Date().getFullYear();
  const start = roundStartYear(local?.group.roundName) ?? thisYear;
  // From 21 in this round down to a baby: someone born last year goes to the waiting list, without error.
  const years = { from: start - 21, to: Math.max(start, thisYear) };

  useEffect(() => {
    if (!local || date) return;
    setDate(parseDate(local.draft.member?.birthDate) ?? { year: start - 10, month: 1, day: 1 });
  }, [local, date, start]);

  useEffect(() => {
    if (!date) return;
    void update((d) => ({ ...d, draft: { ...d.draft, member: { ...d.draft.member, birthDate: formatDate(date) } } }));
  }, [date, update]);

  const section = useMemo(
    () => (local && date ? sectionFor(local.group.sections, local.group.roundName, date.year) : undefined),
    [local, date],
  );

  const next = async () => {
    if (!local || !date || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await saveOnServer();
      nav.forward(fromReview ? STEPS.review : STEPS.guardians);
    } catch (e) {
      setError(applicationError(e));
    } finally {
      setBusy(false);
    }
  };

  const name = local?.draft.member?.name ?? "";
  const message = error ?? (failed !== undefined ? applicationError(failed) : undefined);
  return (
    <Screen
      header={<StepTop step={3} back={fromReview ? `${STEPS.name}?${FROM_REVIEW}` : STEPS.name} />}
      gap={28}
      onSubmit={next}
      footerClassName={s.sectionPanel}
      actions={
        <>
          <Feather color="var(--color-morado-claro)" className={s.feather10} />
          <div className={s.due} aria-live="polite">
            {date && local && (
              section ? (
                <>
                  <span className={s.dueKicker}>{t("application.birth.due")}</span>
                  <span key={section.type} className={[s.display, s.dueName].join(" ")}>{section.name}</span>
                  <span className={s.dueAges}>{t("application.birth.ages", { min: section.minAge, max: section.maxAge })}</span>
                </>
              ) : (
                <>
                  <span className={s.dueKicker}>{t("application.birth.waitlistDue")}</span>
                  <span key="waitlist" className={[s.display, s.dueName].join(" ")}>{t("application.birth.waitlist")}</span>
                  <span className={s.dueAges}>{t("application.birth.waitlistWhy")}</span>
                </>
              )
            )}
          </div>
          <div className={s.panelAction}>
            {message && <Notice>{t(message)}</Notice>}
            <StepAction kind="white" label={t("application.next")} ready={Boolean(date)} busy={busy} failed={failed !== undefined} retry={retry} />
          </div>
        </>
      }
    >
      <Headline>{t("application.birth.title", { name })}</Headline>
      {date ? (
        <DateWheel
          value={date}
          onChange={setDate}
          years={years}
          labels={{ day: t("application.birth.day"), month: t("application.birth.month"), year: t("application.birth.year") }}
          monthName={months}
        />
      ) : (
        <div className={s.wheel} aria-busy="true" />
      )}
    </Screen>
  );
}
