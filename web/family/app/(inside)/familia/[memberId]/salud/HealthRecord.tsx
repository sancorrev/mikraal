"use client";

import { HealthGate, HealthMissing, useHealthRecord } from "@/components/inside/health/HealthGate";
import { RecordBlocks } from "@/components/inside/health/RecordBlocks";
import { useInside } from "@/components/inside/InsideProvider";
import { Highlighted, Row, RowIcon, Tick, Title, WithBar } from "@/components/inside/pieces";
import { Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { ButtonLink, Icon, SquareLink } from "@/components/ui";
import { childrenApi } from "@/lib/children/client";
import { dayMonthYear, weekdayDate } from "@/lib/dates";
import { shortName } from "@/lib/groups/names";
import { capital, sectionWords } from "@/lib/health/describe";
import { questionsOf, unansweredCount } from "@/lib/health/questions";
import type { HealthChange, HealthRecord } from "@/lib/health/types";
import { fullName, joinNames } from "@/lib/people";
import type { Whose } from "@/lib/whose";
import { Adjusted, Rejected } from "./Resolution";
import u from "@/components/inside/inside.module.css";
import s from "@/components/inside/blocks.module.css";

/** 27 · The health record of a child, or one's own. */
export function HealthRecordScreen({ place }: { place: string }) {
  const { onlyMe } = useInside();
  const back = onlyMe ? "/familia" : `/familia/${place}`;
  return <HealthGate place={place} back={back}>{(whose) => <Loaded whose={whose} back={back} />}</HealthGate>;
}

function Loaded({ whose, back }: { whose: Whose; back: string }) {
  const t = useT();
  const loaded = useHealthRecord(whose);
  const record = loaded.data;
  if (!record) return <HealthMissing whose={whose} back={back} loaded={loaded} />;
  const header = (
    <>
      <SquareLink href={back} label={t("common.back")} />
      {!whose.isMe && <p className={s.who}>{whose.name}</p>}
    </>
  );
  const body = (
    <>
      <Staleness at={loaded.at} error={loaded.error} />
      <Content record={record} whose={whose} />
    </>
  );
  if (!record.canSubmit) {
    return (
      <WithBar>
        <div className={[u.margin, u.screen].join(" ")}>
          <div className={u.screenTop}>{header}</div>
          {body}
        </div>
      </WithBar>
    );
  }
  const label = record.pendingChange
    ? "health.sendAnother"
    : record.approved
      ? "health.sendChange"
      : record.lastResolution?.status === "rejected"
        ? "health.rejected.again"
        : "health.fillIn";
  return (
    <Screen gap={28} header={header} offlineMessage="inside.offlineShort" actions={<ButtonLink href={`/familia/${whose.place}/salud/rellenar`} arrow>{t(label)}</ButtonLink>}>
      {body}
    </Screen>
  );
}

function Content({ record, whose }: { record: HealthRecord; whose: Whose }) {
  const t = useT();
  const locale = useLocale();
  const { group } = useInside();
  const { approved, pendingChange, lastResolution, form } = record;
  const title = <Title as="h1" size={44}>{t(whose.isMe ? "health.titleMe" : "health.title")}</Title>;
  const words = sectionWords(t, whose.section?.name);
  const left = approved ? unansweredCount(approved.content, form.fields) : 0;
  const rejected = !pendingChange && lastResolution?.status === "rejected" ? lastResolution : undefined;
  const adjusted = !pendingChange && lastResolution?.status === "adjusted" ? lastResolution : undefined;

  if (!approved && !pendingChange) {
    return (
      <>
        <div className={s.titles}>
          {title}
          {rejected && <Rejected change={rejected} never />}
          {!rejected && <NeverHelp record={record} whose={whose} />}
        </div>
        {!rejected && <Never whose={whose} questions={questionsOf(form.fields).length} canSubmit={record.canSubmit} />}
        <OnlySee record={record} whose={whose} />
      </>
    );
  }
  return (
    <>
      <div className={s.titles}>
        {title}
        {pendingChange && <Pending change={pendingChange} whose={whose} reviewer={words.reviewer} />}
        {rejected && <Rejected change={rejected} />}
        {adjusted && <Adjusted change={adjusted} fields={form.fields} person={whose} />}
        {approved && !pendingChange && !adjusted && (
          <p className={s.reviewed}><Tick /><span>{t("health.lastReview", { date: dayMonthYear(locale, approved.reviewedAt) })}</span></p>
        )}
        {left > 0 && !pendingChange && record.canSubmit && <p>{t(left === 1 ? "health.leftOne" : "health.leftMany", { count: left })}</p>}
        <OnlySee record={record} whose={whose} />
      </div>
      {!approved && <p className={u.help17}>{t("health.nothingApproved")}</p>}
      {approved && pendingChange && (
        <div className={s.heading}>
          <Title as="h2" size={34}>{t("health.approved")}</Title>
          <p className={u.help17}>{t("health.approved.help", { date: dayMonthYear(locale, approved.reviewedAt) })}</p>
        </div>
      )}
      {approved && <RecordBlocks content={approved.content} fields={form.fields} person={whose} groupName={group && shortName(group.name)} />}
      <Row plain href={`/familia/${whose.place}/salud/quien-la-ve`} lead={<RowIcon name="eye" />} title={t("health.whoSees")} detail={capital(words.row, locale)} />
    </>
  );
}

function Pending({ change, whose, reviewer }: { change: HealthChange; whose: Whose; reviewer: string }) {
  const t = useT();
  const locale = useLocale();
  return (
    <section className={s.block}>
      <div className={s.withIcon}><Icon name="clock" size={24} /><Title as="h2" size={27}>{t("health.pending.title")}</Title></div>
      <p>{t("health.pending.sent", { date: weekdayDate(locale, change.submittedAt), section: reviewer })}</p>
      <ButtonLink kind="white" trailing="chevronRight" href={`/familia/${whose.place}/salud/cambio`}>{t("health.pending.see")}</ButtonLink>
    </section>
  );
}

function NeverHelp({ record, whose }: { record: HealthRecord; whose: Whose }) {
  const t = useT();
  const text = record.unreadable ? t("health.unreadable") : !record.canSubmit ? t("health.neverOnlySee") : whose.isMe ? t("health.neverMe") : t("health.never", { name: whose.name });
  return <p className={u.help17}>{text}</p>;
}

function Never({ whose, questions, canSubmit }: { whose: Whose; questions: number; canSubmit: boolean }) {
  const t = useT();
  const { reviewer } = sectionWords(t, whose.section?.name);
  return (
    <>
      <section className={[s.block, s.lila].join(" ")}>
        <div className={s.withIcon}><Icon name="attention" size={24} /><Title as="h2" size={27}>{t("health.never.all")}</Title></div>
        <p>{whose.isMe ? t("health.never.unknownMe") : t("health.never.unknown", { name: whose.name })}</p>
      </section>
      <ul className={s.lines}>
        {canSubmit && <li className={s.line}><Icon name="clock" /><span>{t("health.never.length", { count: questions })}</span></li>}
        <li className={s.line}>
          <Icon name="eye" />
          <span>{whose.isMe ? t("health.never.whoSeesMe", { section: reviewer }) : t("health.never.whoSees", { section: reviewer, name: whose.name })}</span>
        </li>
      </ul>
    </>
  );
}

/** Who can change it comes with the child's record, which is another call. If it does not arrive, only who decides it is said. */
function OnlySee({ record, whose }: { record: HealthRecord; whose: Whose }) {
  return record.canSubmit || whose.isMe ? null : <WhoCan whose={whose} />;
}

function WhoCan({ whose }: { whose: Whose }) {
  const t = useT();
  const locale = useLocale();
  const { data } = useLoaded(whose.id, () => childrenApi.record(whose.id));
  const able = data?.guardians.filter((g) => !g.isMe && g.rights.includes("documents") && g.rights.includes("view")).map(fullName) ?? [];
  const placeholder = "{names}";
  return (
    <section className={s.block}>
      <Title as="h2" size={27}>{t("health.onlySee")}</Title>
      <p>
        {able.length === 0 ? (
          t("health.onlySee.nobody")
        ) : (
          <Highlighted text={t(able.length === 1 ? "health.onlySee.who" : "health.onlySee.whoMany")} value={joinNames(locale, able)} placeholder={placeholder} />
        )}
      </p>
    </section>
  );
}
