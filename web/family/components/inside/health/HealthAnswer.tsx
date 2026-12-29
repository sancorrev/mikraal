"use client";

import { useInside } from "@/components/inside/InsideProvider";
import { Tick, Title } from "@/components/inside/pieces";
import { Staleness } from "@/components/inside/states";
import { useLocale, useT } from "@/components/Locale";
import { Button, Icon, Notice, SquareLink } from "@/components/ui";
import { dayMonthYear, weekdayDate } from "@/lib/dates";
import { shortName } from "@/lib/groups/names";
import { sectionWords } from "@/lib/health/describe";
import { useStepNav } from "@/lib/step-nav";
import type { HealthBlockAnswer } from "@/lib/update-periods/types";
import type { Whose } from "@/lib/whose";
import { HealthGate, HealthMissing, useHealthRecord } from "./HealthGate";
import { RecordBlocks } from "./RecordBlocks";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";

interface Props {
  /** Whose record it is, as in the addresses. */
  place: string;
  back: string;
  /** The person has looked at it and leaves it as it is. */
  onAnswer: (whose: Whose, given: Exclude<HealthBlockAnswer, "changed">) => void;
  /** Where it is changed. */
  changeAt: (whose: Whose) => string;
  /** The answer is on its way. */
  busy?: boolean;
  /** Answering needs a connection. */
  offline?: boolean;
  problem?: string;
}

/** 31 and 32 · «¿Su salud sigue igual?». Opening it is what lets the account answer: the server keeps a trace of it. */
export function HealthAnswer(props: Props) {
  return <HealthGate place={props.place} back={props.back}>{(whose) => <Loaded {...props} whose={whose} />}</HealthGate>;
}

function Loaded({ whose, back, onAnswer, changeAt, busy, offline, problem }: Props & { whose: Whose }) {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const { group } = useInside();
  const loaded = useHealthRecord(whose);
  const record = loaded.data;
  if (!record) return <HealthMissing whose={whose} back={back} loaded={loaded} />;
  const { approved, pendingChange } = record;
  const never = !approved && !pendingChange;
  const change = () => nav.replace(changeAt(whose));
  const same = () => !busy && onAnswer(whose, never ? "not-filled" : "unchanged");
  const leave = { onClick: same, "aria-busy": busy };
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
        {offline && <Notice>{t("inside.offlineShort")}</Notice>}
        {problem && <Notice>{problem}</Notice>}
        {never ? (
          <>
            <Button arrow onClick={change}>{t("health.fillIn")}</Button>
            <Button kind={offline ? "disabled" : "quiet"} {...leave}>{t(busy ? "common.busy" : "review.health.leave")}</Button>
          </>
        ) : (
          <>
            <Button kind={offline ? "disabled" : "primary"} trailing="check" {...leave}>{t(busy ? "common.busy" : "review.same")}</Button>
            <Button kind="quiet" arrow onClick={change}>{t("health.sendChange")}</Button>
          </>
        )}
      </div>
    </main>
  );
}
