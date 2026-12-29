"use client";

import { ChangedBlocks } from "@/components/inside/ChangedBlocks";
import { useInside } from "@/components/inside/InsideProvider";
import { Tick, Title, WithBar } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { ButtonLink, Icon, SquareLink } from "@/components/ui";
import { dataChangesApi } from "@/lib/data-changes/client";
import { ANSWER, FIELD_TITLE, FIX, valueOf, valueText } from "@/lib/data-changes/describe";
import { openRequest } from "@/lib/data-changes/request";
import type { DataChange, DataChanges } from "@/lib/data-changes/types";
import { dayMonthYear, weekdayDate } from "@/lib/dates";
import { shortName } from "@/lib/groups/names";
import { whoseOf, type Whose } from "@/lib/whose";
import u from "@/components/inside/inside.module.css";
import s from "@/components/inside/blocks.module.css";

/** 30 · What was asked for and, once the group has answered, what it said about each thing. */
export function DataRequest({ place, requestId }: { place: string; requestId: string }) {
  const t = useT();
  const back = `/familia/${place}`;
  const { data, at, error, loading, reload } = useLoaded(`${place}/${requestId}`, async () => {
    const [whose, changes] = await Promise.all([whoseOf(place), dataChangesApi.of(place)]);
    return { whose, changes };
  }, { watch: true });
  const request = data?.changes.changeRequests.find((r) => r.id === requestId);
  return (
    <WithBar busy={loading}>
      <div className={[u.margin, u.screen].join(" ")}>
        <div className={u.screenTop}>
          <SquareLink href={back} label={t("common.back")} />
          {data && <p className={s.who}>{data.whose.isMe ? t("data.ofMe") : data.whose.name}</p>}
        </div>
        {data && <Staleness at={at} error={error} />}
        {data && request && <Answer whose={data.whose} changes={data.changes} request={request} />}
        {data && !request && <p>{t("data.gone")}</p>}
      </div>
      {!data && (error === undefined || loading ? <Loading /> : <LoadFailed error={error} retry={reload} messages={{ "not-found": "child.notFound", "missing-right": "family.notAllowed" }} />)}
    </WithBar>
  );
}

function Answer({ whose, changes, request: r }: { whose: Whose; changes: DataChanges; request: DataChange }) {
  const t = useT();
  const locale = useLocale();
  const { group } = useInside();
  const open = r.status === "submitted";
  const canChange = whose.myRights.includes("documents");
  const current = changes.current ?? {};
  const askedAgain = openRequest(changes)?.fields ?? [];
  const rejected = r.decisions.filter((d) => d.decision === "reject");
  const approved = r.decisions.filter((d) => d.decision === "approve");
  return (
    <>
      <div className={s.heading}>
        <Title as="h1" size={44}>{t(ANSWER[r.status])}</Title>
        <p className={u.help17}>
          {open ? `${t("home.inReviewSince", { date: weekdayDate(locale, r.submittedAt) })}.` : t("data.answerOf", { group: group ? shortName(group.name) : "", date: dayMonthYear(locale, r.resolvedAt ?? r.submittedAt) })}
        </p>
      </div>
      {open && <ChangedBlocks blocks={r.fields.map((f) => ({ title: t(FIELD_TITLE[f]), changes: [{ before: valueText(t, locale, f, r.before), after: valueOf(locale, f, r.value) ?? t("data.removed") }] }))} />}
      {rejected.map(({ field, reason }) => (
        <section key={field} className={[s.block, s.lila].join(" ")}>
          <p className={[s.line, s.semibold].join(" ")}><Icon name="attention" /><span>{t("data.fieldRejected", { field: t(FIELD_TITLE[field]) })}</span></p>
          <div className={s.closer}>
            <p className={s.small}>{t("data.asked")}</p>
            {field === "phone" ? <Title as="p" size={27}>{valueOf(locale, field, r.value) ?? t("data.removed")}</Title> : <p className={s.semibold}>{valueOf(locale, field, r.value) ?? t("data.removed")}</p>}
          </div>
          {reason && <div className={s.closer}><p className={s.small}>{t("data.reason")}</p><p>«{reason}»</p></div>}
          <p className={s.small}>{valueOf(locale, field, current) ? t("data.stillSays", { value: valueText(t, locale, field, current).replace("\n", ", ") }) : t("data.stillNothing")}</p>
          {/* Once it has been asked for again, there is nothing to correct here. */}
          {canChange && (askedAgain.includes(field) ? <p className={s.name}>{t("data.askedAgain")}</p> : <ButtonLink href={`/familia/${whose.place}/datos/cambiar?corregir=${r.id}&dato=${field}`} arrow>{t(FIX[field])}</ButtonLink>)}
        </section>
      ))}
      {approved.map(({ field }) => (
        <section key={field} className={s.approved}>
          <p className={s.reviewed}><Tick /><span>{t("data.fieldApproved", { field: t(FIELD_TITLE[field]) })}</span></p>
          <p className={s.approvedText}>{valueOf(locale, field, r.value) ?? t("data.removed")}</p>
        </section>
      ))}
      <p className={[s.small, s.soft].join(" ")}>{r.submittedBy.isMe ? t("data.askedByMe", { date: dayMonthYear(locale, r.submittedAt) }) : t("data.askedBy", { name: r.submittedBy.name, date: dayMonthYear(locale, r.submittedAt) })}</p>
      {open && canChange && <ButtonLink href={`/familia/${whose.place}/datos/cambiar`} kind="quiet" arrow>{t("data.change")}</ButtonLink>}
    </>
  );
}
