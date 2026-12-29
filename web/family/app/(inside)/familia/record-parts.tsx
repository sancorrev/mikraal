"use client";

import type { ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { AreaFailed, Pairs, Row, RowIcon, Section, Segments, Title, Zone } from "@/components/inside/pieces";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { ButtonLink, Icon } from "@/components/ui";
import { splitRights } from "@/lib/children/describe";
import type { ChildRecord, Right } from "@/lib/children/types";
import { dataChangesApi } from "@/lib/data-changes/client";
import { ANSWER, FIELD_TITLE } from "@/lib/data-changes/describe";
import { FIELDS, lastResolved, openRequest } from "@/lib/data-changes/request";
import { dayMonth, dayMonthYear, longDay } from "@/lib/dates";
import { isSigned, isWaiting } from "@/lib/documents/describe";
import type { DocumentOverview, FamilyDocument } from "@/lib/documents/types";
import { ACTING } from "@/lib/me/acting";
import { joinNames } from "@/lib/people";
import type { Whose } from "@/lib/whose";
import u from "@/components/inside/inside.module.css";
import s from "./family.module.css";

/** What a child's record (16) and one's own have in common. */

export function RecordTop({ person, children }: { person: Pick<ChildRecord, "name" | "surnames" | "section" | "inGroupSince">; children: ReactNode }) {
  const t = useT();
  return (
    <Zone feather="record" className={s.recordTop}>
      {children}
      <div className={s.names}>
        <Title as="h1" size={44}>{`${person.name}\n${person.surnames}`}</Title>
        <p className={s.strong}>
          {[person.section?.name, person.inGroupSince && t("child.since", { round: person.inGroupSince })].filter(Boolean).join(" · ")}
        </p>
      </div>
    </Zone>
  );
}

/** What is wrong with a document, in one line. Whose turn it is depends on what the account can do. */
function lineOf(d: FamilyDocument, whose: Whose): MessageKey {
  if (d.lastRejected) return whose.myRights.includes("documents") ? "child.yourTurn" : "child.rejected";
  if (isSigned(d)) return whose.isMe ? "me.signature" : "child.signature";
  return d.status === "expired" ? "child.expired" : "child.missing";
}

/** The documents load on their own: if they fail, the rest of the record stays. */
export function DocumentsArea({ loaded, whose }: { loaded: ReturnType<typeof useLoaded<DocumentOverview>>; whose: Whose }) {
  const t = useT();
  if (loaded.data) return <Documents whose={whose} overview={loaded.data} />;
  if (loaded.error === undefined) return <p role="status">{t("inside.loading")}</p>;
  return <AreaFailed title={t("home.areaFailed", { area: t("home.area.documents") })} help={t("home.areaFailedHelp")} retry={loaded.reload} busy={loaded.loading} />;
}

function Documents({ whose, overview }: { whose: Whose; overview: DocumentOverview }) {
  const t = useT();
  return (
    <section className={u.section}>
      <div>
        <h2 className={s.smallTitle}>{t(whose.isMe ? "me.documents" : "child.documents")}</h2>
        {overview.total > 0 ? (
          <Title as="p" size={44} className={s.count}>{t("child.upToDate", { done: overview.upToDate, total: overview.total })}</Title>
        ) : (
          <p className={s.count}>{t("child.noDocuments")}</p>
        )}
      </div>
      {overview.total > 0 && <Segments done={overview.upToDate} total={overview.total} />}
      {overview.documents.filter(isWaiting).map((d) => <p key={d.type.id} className={s.small}>{t(lineOf(d, whose), { document: d.type.name })}</p>)}
      {overview.documents.length > 0 && (
        <ButtonLink href={`/familia/${whose.place}/documentos`} arrow>{t(whose.isMe ? "me.seeDocuments" : "child.seeDocuments")}</ButtonLink>
      )}
    </section>
  );
}

/**
 * 30 · The way into the health record. Without the date of its last review, as drawn: reading it is opening the record,
 * which is only done in its own screen (decision S300).
 */
export function HealthArea({ place }: { place: string }) {
  const t = useT();
  return (
    <Section title={t("health.section")} className={u.tight}>
      <Row plain href={`/familia/${place}/salud`} lead={<RowIcon name="document" />} title={t("health.title")} detail={t("health.rowDetail")} />
    </Section>
  );
}

type Datum = Pick<ChildRecord, "birthDate" | "address" | "phone" | "school">;

/** What somebody can and cannot do, with words: for a child, or without one for the person who is looking. */
export function RightsLines({ rights, child, isMe }: { rights: readonly Right[]; child?: string; isMe?: boolean }) {
  const t = useT();
  const locale = useLocale();
  const { can, cannot } = child === undefined ? splitRights(rights, ACTING) : splitRights(rights);
  const words = (keys: MessageKey[]) => keys.map((key) => t(key, { name: child ?? "" }));
  // «firmar ni pagar», «entregar documentos, firmar ni pagar».
  const last = words(cannot).at(-1) ?? "";
  const neither = cannot.length > 1 ? t("child.neither", { list: words(cannot).slice(0, -1).join(", "), last }) : last;
  return (
    <div className={s.guardianRights}>
      {can.length > 0 && (
        <p className={[s.small, s.right].join(" ")}>
          <Icon name="check" size={20} />
          <span>{t(isMe ? "child.youCan" : "child.theyCan", { list: joinNames(locale, words(can)) })}</span>
        </p>
      )}
      {cannot.length > 0 && (
        <p className={[s.small, s.right].join(" ")}>
          <Icon name="close" size={20} />
          <span>{t(isMe ? "child.youCannot" : "child.theyCannot", { list: neither })}</span>
        </p>
      )}
    </div>
  );
}

/**
 * 30 · Somebody's data, what of it is under review and how to ask for a change. The request is asked for apart: without it
 * the record still says which data are under review.
 */
export function DataArea({ title, record, place, canChange }: { title: string; record: Datum & { pendingDataFields?: string[] }; place: string; canChange: boolean }) {
  const t = useT();
  const locale = useLocale();
  const { data } = useLoaded(place, () => dataChangesApi.of(place));
  const open = data && openRequest(data);
  const answered = data && lastResolved(data);
  const names = joinNames(locale, FIELDS.filter((f) => (open?.fields ?? record.pendingDataFields ?? []).includes(f)).map((f) => t(FIELD_TITLE[f])));
  return (
    <Section title={title}>
      <PersonData record={record} />
      {names && (
        <p className={s.inReview}>
          <Icon name="clock" />
          <span><b>{t("data.fieldsInReview", { list: names })}</b>{open && ` ${t("data.askedToChange", { date: dayMonth(locale, open.submittedAt) })}`}</span>
        </p>
      )}
      {!open && answered && (
        <Row plain href={`/familia/${place}/datos/${answered.id}`} lead={<RowIcon name="document" />} title={t("data.lastAnswer")} detail={`${t(ANSWER[answered.status])} · ${dayMonthYear(locale, answered.resolvedAt ?? answered.submittedAt)}`} />
      )}
      {canChange && <ButtonLink href={`/familia/${place}/datos/cambiar`} kind="quiet" arrow>{t("data.change")}</ButtonLink>}
    </Section>
  );
}

function PersonData({ record }: { record: Datum }) {
  const t = useT();
  const locale = useLocale();
  const pairs: (readonly [string, string])[] = [[t("child.birth"), longDay(locale, record.birthDate)]];
  if (record.address) {
    pairs.push([t("child.address"), record.address.line], [t("child.town"), `${record.address.postalCode} ${record.address.municipality}`]);
  }
  if (record.phone) pairs.push([t("child.phone"), record.phone.replaceAll(" ", "\u00a0")]);
  if (record.school) pairs.push([t("child.school"), record.school]);
  return <Pairs pairs={pairs} />;
}
