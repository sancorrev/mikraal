"use client";

import { RecordLoading } from "@/components/inside/loading";
import { Initial, Section, WithBar } from "@/components/inside/pieces";
import { LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import { SquareLink } from "@/components/ui";
import { childrenApi } from "@/lib/children/client";
import type { SeenGuardian } from "@/lib/children/types";
import { documentsApi } from "@/lib/documents/client";
import { fullName, initials, relationshipText } from "@/lib/people";
import { DataArea, DocumentsArea, HealthArea, RecordTop, RightsLines } from "../record-parts";
import u from "@/components/inside/inside.module.css";
import s from "../family.module.css";

/** 16 · A child's record. Two answers: the record, and the documents, which can fail on their own. */
export function Record({ memberId }: { memberId: string }) {
  const t = useT();
  const record = useLoaded(memberId, () => childrenApi.record(memberId));
  const documents = useLoaded(`${memberId}/documents`, () => documentsApi.of(memberId));
  const { data } = record;
  const back = <SquareLink href="/familia" label={t("common.back")} onLight />;
  if (!data && record.loading) return <WithBar busy><RecordLoading>{back}</RecordLoading></WithBar>;
  if (!data) {
    return (
      <WithBar>
        <div className={[u.margin, s.page].join(" ")}>
          <SquareLink href="/familia" label={t("common.back")} />
          <LoadFailed error={record.error} retry={record.reload} messages={{ "not-found": "child.notFound", "missing-right": "family.notAllowed" }} />
        </div>
      </WithBar>
    );
  }
  return (
    <WithBar>
      <RecordTop person={data}>{back}</RecordTop>
      <div className={[u.sheet, s.sheet].join(" ")}>
        <Staleness at={record.at} error={record.error} />
        <DocumentsArea loaded={documents} whose={{ ...data, place: data.id, isMe: false }} />
        <HealthArea place={data.id} />
        <Section title={t("child.guardians", { name: data.name })}>
          <ul className={u.cards}>{data.guardians.map((g) => <li key={g.personId}><Guardian guardian={g} child={data.name} /></li>)}</ul>
          <p className={u.help}>{t("child.custody")}</p>
        </Section>
        <DataArea title={t("child.data")} record={data} place={data.id} canChange={data.myRights.includes("documents")} />
      </div>
    </WithBar>
  );
}

/** What each guardian can and cannot do, with words. */
function Guardian({ guardian: g, child }: { guardian: SeenGuardian; child: string }) {
  const t = useT();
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
      <RightsLines rights={g.rights} child={child} isMe={g.isMe} />
    </div>
  );
}
