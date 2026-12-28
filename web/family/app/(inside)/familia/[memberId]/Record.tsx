"use client";

import { AreaFailed, Initial, Pairs, Section, Segments, Title, WithBar, Zone } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { ButtonLink, Icon, SquareLink } from "@/components/ui";
import type { MessageKey } from "@mikraal/common/i18n";
import { childrenApi } from "@/lib/children/client";
import { splitRights } from "@/lib/children/describe";
import type { ChildRecord, SeenGuardian } from "@/lib/children/types";
import { longDay } from "@/lib/dates";
import { documentsApi } from "@/lib/documents/client";
import { isSigned } from "@/lib/documents/describe";
import type { DocumentOverview, FamilyDocument } from "@/lib/documents/types";
import { fullName, initials, joinNames, relationshipText } from "@/lib/people";
import u from "@/components/inside/inside.module.css";
import s from "../family.module.css";

/** 16 · A child's record. Two answers: the record, and the documents, which can fail on their own. */
export function Record({ memberId }: { memberId: string }) {
  const t = useT();
  const record = useLoaded(memberId, () => childrenApi.record(memberId));
  const documents = useLoaded(`${memberId}/documents`, () => documentsApi.ofChild(memberId));
  const { data } = record;
  if (!data) {
    return (
      <WithBar busy={record.loading}>
        <div className={[u.margin, s.page].join(" ")}><SquareLink href="/familia" label={t("common.back")} /></div>
        {record.error === undefined || record.loading ? (
          <Loading />
        ) : (
          <LoadFailed error={record.error} retry={record.reload} messages={{ "not-found": "child.notFound", "missing-right": "family.notAllowed" }} />
        )}
      </WithBar>
    );
  }
  return (
    <WithBar>
      <Zone feather="record" className={s.recordTop}>
        <SquareLink href="/familia" label={t("common.back")} onLight />
        <div className={s.names}>
          <Title as="h1" size={44}>{`${data.name}\n${data.surnames}`}</Title>
          <p className={s.strong}>
            {[data.section?.name, data.inGroupSince && t("child.since", { round: data.inGroupSince })].filter(Boolean).join(" · ")}
          </p>
        </div>
      </Zone>
      <div className={[u.sheet, s.sheet].join(" ")}>
        <Staleness at={record.at} error={record.error} />
        {documents.data ? (
          <Documents record={data} overview={documents.data} />
        ) : documents.error !== undefined ? (
          <AreaFailed title={t("home.areaFailed", { area: t("home.area.documents") })} help={t("home.areaFailedHelp")} retry={documents.reload} busy={documents.loading} />
        ) : (
          <p role="status">{t("inside.loading")}</p>
        )}
        <Section title={t("child.guardians", { name: data.name })}>
          <ul className={u.cards}>{data.guardians.map((g) => <li key={g.personId}><Guardian guardian={g} child={data.name} /></li>)}</ul>
          <p className={u.help}>{t("child.custody")}</p>
        </Section>
        <Section title={t("child.data")}><Data record={data} /></Section>
      </div>
    </WithBar>
  );
}

/** What is wrong with a document, in one line. Whose turn it is depends on what the account can do. */
function lineOf(d: FamilyDocument, record: ChildRecord): MessageKey {
  if (d.lastRejected) return record.myRights.includes("documents") ? "child.yourTurn" : "child.rejected";
  if (isSigned(d)) return "child.signature";
  return d.status === "expired" ? "child.expired" : "child.missing";
}

function Documents({ record, overview }: { record: ChildRecord; overview: DocumentOverview }) {
  const t = useT();
  const waiting = overview.documents.filter((d) => d.lastRejected || d.actionNeeded);
  return (
    <section className={u.section}>
      <div>
        <h2 className={s.smallTitle}>{t("child.documents")}</h2>
        {overview.total > 0 ? (
          <Title as="p" size={44} className={s.count}>{t("child.upToDate", { done: overview.upToDate, total: overview.total })}</Title>
        ) : (
          <p className={s.count}>{t("child.noDocuments")}</p>
        )}
      </div>
      {overview.total > 0 && <Segments done={overview.upToDate} total={overview.total} />}
      {waiting.map((d) => <p key={d.type.id} className={s.small}>{t(lineOf(d, record), { document: d.type.name })}</p>)}
      {overview.documents.length > 0 && <ButtonLink href={`/familia/${record.id}/documentos`} arrow>{t("child.seeDocuments")}</ButtonLink>}
    </section>
  );
}

/** What each guardian can and cannot do, with words. */
function Guardian({ guardian: g, child }: { guardian: SeenGuardian; child: string }) {
  const t = useT();
  const locale = useLocale();
  const { can, cannot } = splitRights(g.rights);
  const words = (keys: MessageKey[]) => keys.map((key) => t(key, { name: child }));
  // «firmar ni pagar», «entregar documentos, firmar ni pagar».
  const last = words(cannot).at(-1) ?? "";
  const neither = cannot.length > 1 ? t("child.neither", { list: words(cannot).slice(0, -1).join(", "), last }) : last;
  const relationship = relationshipText(t, g.relationship);
  return (
    <div className={s.guardian}>
      <div className={s.guardianWho}>
        <Initial main={g.isMe}>{initials(g)}</Initial>
        <span className={u.grow}>
          <span className={u.rowTitle}>{fullName(g)}</span>
          <span className={u.rowDetail}>{[relationship, g.isMe && t("child.you")].filter(Boolean).join(" · ")}</span>
        </span>
      </div>
      <div className={s.guardianRights}>
        {can.length > 0 && (
          <p className={[s.small, s.right].join(" ")}>
            <Icon name="check" size={20} />
            <span>{t(g.isMe ? "child.youCan" : "child.theyCan", { list: joinNames(locale, words(can)) })}</span>
          </p>
        )}
        {cannot.length > 0 && (
          <p className={[s.small, s.right].join(" ")}>
            <Icon name="close" size={20} />
            <span>{t(g.isMe ? "child.youCannot" : "child.theyCannot", { list: neither })}</span>
          </p>
        )}
      </div>
    </div>
  );
}

function Data({ record }: { record: ChildRecord }) {
  const t = useT();
  const locale = useLocale();
  const pairs: (readonly [string, string])[] = [[t("child.birth"), longDay(locale, record.birthDate)]];
  if (record.address) {
    pairs.push([t("child.address"), record.address.line], [t("child.town"), `${record.address.postalCode} ${record.address.municipality}`]);
  }
  if (record.phone) pairs.push([t("child.phone"), record.phone]);
  if (record.school) pairs.push([t("child.school"), record.school]);
  return <Pairs pairs={pairs} />;
}
