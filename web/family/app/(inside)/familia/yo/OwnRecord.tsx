"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useInside } from "@/components/inside/InsideProvider";
import { RecordLoading } from "@/components/inside/loading";
import { Initial, Section, WithBar } from "@/components/inside/pieces";
import { LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { ButtonLink, SquareLink } from "@/components/ui";
import { dayMonth } from "@/lib/dates";
import { documentsApi } from "@/lib/documents/client";
import { ownRecordApi } from "@/lib/me/client";
import { ME, type Authorization, type MyRecord } from "@/lib/me/types";
import { fullName, initials, relationshipText } from "@/lib/people";
import { whoseMine } from "@/lib/whose";
import { DataArea, DocumentsArea, HealthArea, RecordTop, RightsLines } from "../record-parts";
import u from "@/components/inside/inside.module.css";
import s from "../family.module.css";

/** 16 · One's own record, from «Yo» in Familia. Whoever only has theirs sees it in «Mi ficha», with the account below. */
export function OwnRecord() {
  const t = useT();
  const router = useRouter();
  const { group, onlyMe } = useInside();
  const { data, at, error, loading, reload } = useLoaded(group?.id ?? "", ownRecordApi.view);
  useEffect(() => {
    if (onlyMe) router.replace("/familia");
  }, [onlyMe, router]);
  const back = <SquareLink href="/familia" label={t("common.back")} onLight />;
  if (data) return <OwnRecordView record={data} top={back} stale={<Staleness at={at} error={error} />} />;
  if (loading) return <WithBar busy><RecordLoading>{back}</RecordLoading></WithBar>;
  return (
    <WithBar>
      <div className={[u.margin, s.page].join(" ")}>
        <SquareLink href="/familia" label={t("common.back")} />
        {at === undefined ? <LoadFailed error={error} retry={reload} /> : <p>{t("child.notFound")}</p>}
      </div>
    </WithBar>
  );
}

export function OwnRecordView(props: { record: MyRecord; top: ReactNode; stale: ReactNode; children?: ReactNode }) {
  const t = useT();
  const { record } = props;
  const documents = useLoaded(`${record.id}/documents`, () => documentsApi.of(ME));
  return (
    <WithBar>
      <RecordTop person={record}>{props.top}</RecordTop>
      <div className={[u.sheet, s.sheet].join(" ")}>
        {props.stale}
        <DocumentsArea loaded={documents} whose={whoseMine(record)} />
        <HealthArea place={ME} />
        <Section title={t("me.acting")}>
          {record.authorizations.length > 0 ? (
            <>
              <p className={u.help17}>{t("me.actingHelp")}</p>
              <ul className={u.cards}>{record.authorizations.map((a) => <li key={a.personId}><WhoActs authorization={a} /></li>)}</ul>
            </>
          ) : (
            <p>{t("me.nobodyActs")}</p>
          )}
        </Section>
        <DataArea title={t("me.data")} record={record} place={ME} canChange />
        {props.children}
      </div>
    </WithBar>
  );
}

/** Until the person confirms it, what there was before stands out: it is theirs to decide. */
function WhoActs({ authorization: a }: { authorization: Authorization }) {
  const t = useT();
  const locale = useLocale();
  const state = a.confirmedAt ? t("me.confirmed", { date: dayMonth(locale, a.confirmedAt) }) : t("me.unconfirmed");
  const decide = `/familia/${ME}/actuar/${a.personId}`;
  return (
    <div className={[s.guardian, a.confirmedAt ? "" : s.unconfirmed].join(" ")}>
      <div className={s.guardianWho}>
        <Initial white={!a.confirmedAt}>{initials(a)}</Initial>
        <span className={u.grow}>
          <span className={u.rowTitle}>{fullName(a)}</span>
          <span className={u.rowDetail}>{[relationshipText(t, a.relationship), state].filter(Boolean).join(" · ")}</span>
        </span>
      </div>
      <RightsLines rights={a.rights} />
      {a.confirmedAt ? (
        <ButtonLink href={decide} kind="white" trailing="chevronRight">{t("me.change")}</ButtonLink>
      ) : (
        <ButtonLink href={decide} arrow>{t("me.review")}</ButtonLink>
      )}
    </div>
  );
}
