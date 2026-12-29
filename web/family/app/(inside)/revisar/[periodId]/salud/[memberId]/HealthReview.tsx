"use client";

import { HealthGate, HealthMissing, useHealthRecord } from "@/components/inside/health/HealthGate";
import { RecordBlocks } from "@/components/inside/health/RecordBlocks";
import { useInside } from "@/components/inside/InsideProvider";
import { Tick, Title } from "@/components/inside/pieces";
import { fromReview, reviewPlace, useReview } from "@/components/inside/ReviewProvider";
import { Staleness } from "@/components/inside/states";
import { useLocale, useT } from "@/components/Locale";
import { Button, Icon, SquareLink } from "@/components/ui";
import { dayMonthYear, weekdayDate } from "@/lib/dates";
import { shortName } from "@/lib/groups/names";
import { sectionWords } from "@/lib/health/describe";
import { useStepNav } from "@/lib/step-nav";
import type { HealthBlockAnswer } from "@/lib/update-periods/types";
import type { Whose } from "@/lib/whose";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";

/** 31 · «¿Su salud sigue igual?». Opening it is what lets the account answer: the server keeps a trace of it. */
export function HealthReview({ periodId, place }: { periodId: string; place: string }) {
  const back = reviewPlace(periodId);
  return <HealthGate place={place} back={back}>{(whose) => <Loaded whose={whose} periodId={periodId} />}</HealthGate>;
}

function Loaded({ whose, periodId }: { whose: Whose; periodId: string }) {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const { group } = useInside();
  const { answer } = useReview(periodId);
  const back = reviewPlace(periodId);
  const loaded = useHealthRecord(whose);
  const record = loaded.data;
  if (!record) return <HealthMissing whose={whose} back={back} loaded={loaded} />;
  const { approved, pendingChange } = record;
  const never = !approved && !pendingChange;
  const leaveAs = (given: HealthBlockAnswer) => {
    answer([whose.id], "health", given);
    nav.back(back);
  };
  const change = () => nav.replace(fromReview(`/familia/${whose.place}/salud/rellenar`, periodId));
  return (
    <main className={u.page}>
      <div className={[u.margin, u.screen].join(" ")}>
        <div className={u.screenTop}>
          <SquareLink href={back} label={t("common.back")} />
          {!whose.isMe && <p className={b.who}>{whose.name}</p>}
        </div>
        <Staleness at={loaded.at} error={loaded.error} />
        <div className={b.titles}>
          <Title as="h1" size={44}>{t(whose.isMe ? "review.health.titleMe" : "review.health.title")}</Title>
          {approved && <p className={b.reviewed}><Tick /><span>{t("health.lastReview", { date: dayMonthYear(locale, approved.reviewedAt) })}</span></p>}
          {!approved && <p className={u.help17}>{record.unreadable ? t("health.unreadable") : pendingChange ? t("health.nothingApproved") : whose.isMe ? t("health.neverMe") : t("health.never", { name: whose.name })}</p>}
          {pendingChange && (
            <p className={b.line}><Icon name="clock" /><span>{t("health.pending.sent", { date: weekdayDate(locale, pendingChange.submittedAt), section: sectionWords(t, whose.section?.name).reviewer })}</span></p>
          )}
        </div>
        {approved && <RecordBlocks content={approved.content} fields={record.form.fields} person={whose} groupName={group && shortName(group.name)} />}
      </div>
      {/* After the record and never fixed, so nobody answers without going through it. */}
      <div className={b.afterText}>
        {never ? <Button arrow onClick={change}>{t("health.fillIn")}</Button> : <Button trailing="check" onClick={() => leaveAs("unchanged")}>{t("review.same")}</Button>}
        {never ? <Button kind="quiet" onClick={() => leaveAs("not-filled")}>{t("review.health.leave")}</Button> : <Button kind="quiet" arrow onClick={change}>{t("health.sendChange")}</Button>}
      </div>
    </main>
  );
}
