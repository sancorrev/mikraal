"use client";

import type { ReactNode } from "react";
import { CloseLink } from "@/components/inside/CloseLink";
import { useInside } from "@/components/inside/InsideProvider";
import { Initial, Row, Title, WithBar } from "@/components/inside/pieces";
import { Waiting } from "@/components/inside/privacy/pieces";
import { Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { eitherOf } from "@/lib/people";
import { privacyApi } from "@/lib/privacy/client";
import { leavePlace, PRIVACY, requestPlace } from "@/lib/privacy/places";
import type { PrivacyPerson } from "@/lib/privacy/types";
import { everybody } from "@/lib/whose";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";
import f from "@/app/(inside)/familia/family.module.css";
import { AskToLeave } from "./AskToLeave";

const load = async () => {
  const [privacy, people] = await Promise.all([privacyApi.view(), everybody()]);
  return { privacy, sections: new Map(people.map((p) => [p.id, p.section?.name])) };
};

/** 46 · One person at a time. Whoever cannot ask is told who can; with only one person there is nothing to choose. */
export function Leaving() {
  const t = useT();
  const { group } = useInside();
  const loaded = useLoaded(group?.id ?? "", load);
  const { data } = loaded;
  const only = data?.privacy.people.length === 1 ? data.privacy.people[0] : undefined;
  if (data && only?.canAsk && !only.openRequestId) return <AskToLeave person={only} privacy={data.privacy} />;
  return (
    <WithBar busy={loaded.loading}>
      <div className={[u.margin, f.page].join(" ")}>
        <CloseLink href={PRIVACY} label="privacy.back" back />
        <Title as="h1" size={44}>{t("leave.who")}</Title>
        {!data ? <Waiting loaded={loaded} titled /> : (
          <>
            <Staleness at={loaded.at} error={loaded.error} />
            {data.privacy.people.length === 0 && <p>{t("leave.nobody")}</p>}
            <ul className={u.rows}>{data.privacy.people.map((p) => <li key={p.id}><Person person={p} section={data.sections.get(p.id)} /></li>)}</ul>
          </>
        )}
      </div>
    </WithBar>
  );
}

function Person({ person: p, section }: { person: PrivacyPerson; section?: string }) {
  const t = useT();
  const locale = useLocale();
  const name = p.isMe ? t("privacy.you") : p.name;
  const lead: ReactNode = <Initial>{p.name.charAt(0)}</Initial>;
  if (p.openRequestId) return <Row href={requestPlace(p.openRequestId)} lead={lead} title={name} detail={t("request.waitingOrOpen")} />;
  if (p.canAsk) return <Row href={leavePlace(p)} lead={lead} title={name} detail={p.inGroup ? section : t(p.isMe ? "leave.goneMe" : "leave.gone")} />;
  return (
    <div className={a.person}>
      {lead}
      <p className={a.text}>
        <span className={a.title}>{name}</span>
        <span className={a.detail}>{p.whoCanAsk.length > 0 ? t("leave.onlyCan", { who: eitherOf(locale, p.whoCanAsk) }) : t("leave.nobodyCan")}</span>
      </p>
    </div>
  );
}
