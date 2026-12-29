"use client";

import type { ReactNode } from "react";
import { type InsideGroup, useInside } from "@/components/inside/InsideProvider";
import { InvitationRow } from "@/components/inside/InvitationRow";
import { AreaFailed, Section, Title, WithBar } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import { Button, ButtonLink } from "@/components/ui";
import { childrenApi } from "@/lib/children/client";
import type { Child, MyChildren } from "@/lib/children/types";
import { documentsApi } from "@/lib/documents/client";
import { countOf } from "@/lib/documents/describe";
import { invitationsApi } from "@/lib/invitations/client";
import { ownRecordApi } from "@/lib/me/client";
import { ME, type MyRecord } from "@/lib/me/types";
import { Account } from "./Account";
import { GroupTop } from "./GroupTop";
import { PersonCard } from "./PersonCard";
import { OwnRecordView } from "./yo/OwnRecord";
import u from "@/components/inside/inside.module.css";
import s from "./family.module.css";

/** 20 · Familia: whoever the account manages in this group and, below, the account. */
export function Family() {
  const { group } = useInside();
  return group ? <InGroup group={group} /> : <NoGroup />;
}

const Page = ({ children, busy }: { children: ReactNode; busy?: boolean }) => (
  <WithBar busy={busy}><div className={[u.margin, s.page].join(" ")}>{children}</div></WithBar>
);

function NoGroup() {
  const t = useT();
  return (
    <Page>
      <GroupTop />
      <div className={s.intro}>
        <Title as="h1" size={44}>{t("family.title")}</Title>
        <p className={s.soft}>{t("family.noGroup")}</p>
      </div>
      <ButtonLink href="/buscar-grupo" arrow>{t("home.findGroup")}</ButtonLink>
      <Account />
    </Page>
  );
}

interface Everybody {
  mine: MyChildren;
  me?: MyRecord;
}

async function load(): Promise<Everybody> {
  const [mine, me] = await Promise.all([childrenApi.list(), ownRecordApi.view()]);
  return { mine, me };
}

function InGroup({ group }: { group: InsideGroup }) {
  const t = useT();
  const { data, at, error, loading, reload } = useLoaded(group.id, load, { watch: true });
  // Somebody who only has their own record: it and the account are one screen.
  if (data?.me && data.mine.children.length === 0) {
    return (
      <OwnRecordView record={data.me} top={<GroupTop onPurple />} stale={<Staleness at={at} error={error} />}>
        <Invitations />
        <Account />
      </OwnRecordView>
    );
  }
  return (
    <Page busy={loading}>
      <GroupTop />
      <div className={s.children}>
        <Title as="h1" size={44}>{t("family.title")}</Title>
        {data && <Staleness at={at} error={error} />}
        {data ? <People {...data} reload={reload} loading={loading} /> : error === undefined || loading ? <Loading untitled /> : <LoadFailed error={error} retry={reload} />}
      </div>
      <Invitations />
      <Account />
    </Page>
  );
}

function People({ mine: { children }, me, reload, loading }: Everybody & { reload: () => void; loading: boolean }) {
  const t = useT();
  if (children.length === 0) return <p className={s.soft}>{t("family.nobody")}</p>;
  const missing = children.some((c) => c.myRights.includes("view") && !c.documents);
  return (
    <>
      <ul className={u.cards}>
        {me && <li><MyCard record={me} /></li>}
        {children.map((child) => <li key={child.id}><ChildCard child={child} /></li>)}
      </ul>
      {missing && <Button kind="secondary" icon="reload" aria-busy={loading} onClick={reload}>{loading ? t("common.busy") : t("home.reload")}</Button>}
    </>
  );
}

function MyCard({ record }: { record: MyRecord }) {
  const t = useT();
  const { data, loading } = useLoaded(record.id, () => documentsApi.of(ME), { watch: true });
  return <PersonCard isMe href={`/familia/${ME}`} name={t("family.me")} section={record.section?.name} documents={data && countOf(data)} loading={loading} />;
}

/** Without the right to see the record: the name, the section and who decides it, never why. */
function ChildCard({ child }: { child: Child }) {
  const t = useT();
  if (child.myRights.includes("view")) {
    return <PersonCard href={`/familia/${child.id}`} name={child.name} section={child.section?.name} documents={child.documents} />;
  }
  return (
    <div className={u.plainCard}>
      <div className={u.childName}>
        <Title as="h2" size={44}>{child.name}</Title>
        {child.section && <p>{child.section.name}</p>}
      </div>
      <p>{t("family.notAllowed")}</p>
    </div>
  );
}

/** Not drawn: an invitation to another group for somebody who already has one, with the row of the home without a group. */
function Invitations() {
  const t = useT();
  const { data, error, loading, reload } = useLoaded("invitations", invitationsApi.pending, { watch: true });
  if (!data) {
    if (error === undefined) return null;
    return <AreaFailed title={t("home.areaFailed", { area: t("home.area.invitations") })} retry={reload} busy={loading} />;
  }
  if (data.length === 0) return null;
  return (
    <Section title={t(data.length === 1 ? "family.invitation" : "family.invitations")}>
      <ul className={u.rows}>{data.map((i) => <InvitationRow key={i.id} invitation={i} />)}</ul>
    </Section>
  );
}
