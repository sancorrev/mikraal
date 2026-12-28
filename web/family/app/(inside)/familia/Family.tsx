"use client";

import Link from "next/link";
import { type InsideGroup, useInside } from "@/components/inside/InsideProvider";
import { GroupMark, Section, Title, WithBar } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import { Button, ButtonLink, Feather, Icon } from "@/components/ui";
import { childrenApi } from "@/lib/children/client";
import type { Child } from "@/lib/children/types";
import { shortName } from "@/lib/groups/names";
import { SignOut } from "./SignOut";
import u from "@/components/inside/inside.module.css";
import s from "./family.module.css";

/**
 * Familia, for now with the children's cards of 20 without the state of their documents and with the two ways to close
 * the session. The rest of 20 comes in the next part.
 */
export function Family() {
  const t = useT();
  const { group, groups, chooseGroup } = useInside();
  return (
    <WithBar>
      <div className={[u.margin, s.page].join(" ")}>
        <GroupMark onLight name={group && shortName(group.name)} />
        {group ? <Children group={group} /> : <NoGroup />}
        <Section title={t("family.account")}>
          {groups.length > 1 && <Button kind="quiet" onClick={chooseGroup}>{t("family.changeGroup")}</Button>}
          <SignOut />
        </Section>
      </div>
    </WithBar>
  );
}

function NoGroup() {
  const t = useT();
  return (
    <>
      <div className={s.intro}>
        <Title as="h1" size={44}>{t("family.title")}</Title>
        <p className={s.soft}>{t("family.noGroup")}</p>
      </div>
      <ButtonLink href="/buscar-grupo" arrow>{t("home.findGroup")}</ButtonLink>
    </>
  );
}

function Children({ group }: { group: InsideGroup }) {
  const t = useT();
  const { data, at, error, loading, reload } = useLoaded(group.id, childrenApi.list, true);
  return (
    <div className={s.children} aria-busy={loading}>
      <Title as="h1" size={44}>{t("family.title")}</Title>
      {data?.length === 0 && <p className={s.soft}>{t("family.nobody")}</p>}
      {data && data.length > 0 && (
        <ul className={u.cards}>{data.map((child) => <li key={child.id}><ChildCard child={child} /></li>)}</ul>
      )}
      {!data && (error === undefined || loading ? <Loading /> : <LoadFailed error={error} retry={reload} />)}
      {data && <Staleness at={at} error={error} />}
    </div>
  );
}

/** Without the right to see the record: the name, the section and who decides it, never why. */
function ChildCard({ child }: { child: Child }) {
  const t = useT();
  if (!child.myRights.includes("view")) {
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
  return (
    <Link href={`/familia/${child.id}`} className={u.childCard}>
      <Feather className={u.featherChild} />
      <span className={u.childName}>
        <Title as="span" size={44}>{child.name}</Title>
        {child.section && <span>{child.section.name}</span>}
      </span>
      <span className={u.childAction}>
        <span>{t("family.seeRecord")}</span>
        <Icon name="arrowRight" />
      </span>
    </Link>
  );
}
