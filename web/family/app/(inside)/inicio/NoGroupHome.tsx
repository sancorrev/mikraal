"use client";

import { useInside } from "@/components/inside/InsideProvider";
import { AreaFailed, GroupMark, Row, RowIcon, Section, Title, WithBar, Zone } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { ButtonLink } from "@/components/ui";
import { shortName } from "@/lib/groups/names";
import { homeApi } from "@/lib/home/client";
import { areaName } from "@/lib/home/describe";
import type { FamilyHome } from "@/lib/home/types";
import { invitationsApi } from "@/lib/invitations/client";
import type { PendingInvitation } from "@/lib/invitations/types";
import { joinNames } from "@/lib/people";
import { FeaturedPending, Hands, PendingRow } from "./rows";
import { useLocalDraft } from "./useLocalDraft";
import u from "@/components/inside/inside.module.css";
import s from "./home.module.css";

/** The invitations are asked apart: if they fail, the rest is shown and it says so. */
async function load(): Promise<{ home: FamilyHome; invitations?: PendingInvitation[] }> {
  const [home, invitations] = await Promise.all([homeApi.view(), invitationsApi.pending().catch(() => undefined)]);
  return { home, invitations };
}

/** 26 · Inicio without a group: an invitation first, then what is half done, then what the group has. */
export function NoGroupHome() {
  const t = useT();
  const loaded = useLoaded("no-group", load, true);
  if (!loaded.data) {
    return (
      <WithBar busy={loaded.loading}>
        {loaded.error === undefined || loaded.loading ? <Loading /> : <LoadFailed error={loaded.error} retry={loaded.reload} />}
      </WithBar>
    );
  }
  const { home, invitations } = loaded.data;
  const failed = [...home.unavailable, ...(invitations ? [] : ["invitations"])];
  return (
    <WithBar busy={loaded.loading}>
      <Content home={home} invitations={invitations ?? []}>
        {failed.map((key) => (
          <AreaFailed key={key} title={t("home.areaFailed", { area: t(areaName(key)) })} help={t("home.areaFailedHelp")} retry={loaded.reload} busy={loaded.loading} />
        ))}
      </Content>
      <Staleness at={loaded.at} error={loaded.error} />
    </WithBar>
  );
}

function Content({ home, invitations, children }: { home: FamilyHome; invitations: PendingInvitation[]; children: React.ReactNode }) {
  const t = useT();
  const { account } = useInside();
  const onlyHere = useLocalDraft(account.id, home);
  const [invitation, ...otherInvitations] = invitations;
  const items = home.pending.items;
  const [first, ...others] = items;
  const waiting = home.inGroupHands.length > 0;
  const top = (
    <>
      <GroupMark />
      <Title as="h1" size={44}>{home.greetingName ? t("home.hello", { name: home.greetingName }) : t("home.helloNoName")}</Title>
    </>
  );
  const resume = onlyHere && <ButtonLink href={onlyHere.step} kind="secondary">{t("application.resume")}</ButtonLink>;

  if (invitation) {
    return (
      <>
        <Zone feather="noGroup" closed className={[s.noGroup, s.invited].join(" ")}>
          {top}
          <Invited invitation={invitation} />
          <ButtonLink href={`/invitaciones/${invitation.id}`} kind="white" arrow>{t("home.seeInvitation")}</ButtonLink>
        </Zone>
        <div className={[u.margin, s.noGroupBody].join(" ")}>
          {children}
          {otherInvitations.length > 0 && (
            <Section title={t("home.otherInvitations")}>
              <ul className={u.rows}>{otherInvitations.map((i) => <InvitationRow key={i.id} invitation={i} />)}</ul>
            </Section>
          )}
          {items.length > 0 && <Section title={t("home.more")}><ul className={u.rows}>{items.map((i) => <PendingRow key={i.reference?.id} item={i} />)}</ul></Section>}
          {resume}
          <Hands items={home.inGroupHands} />
          <Section title={t("home.notYourGroup")}>
            <ButtonLink href="/buscar-grupo" kind="quiet" arrow>{t("home.findGroup")}</ButtonLink>
          </Section>
        </div>
      </>
    );
  }
  if (first) {
    return (
      <>
        <Zone feather="noGroup" closed className={[s.noGroup, s.waiting].join(" ")}>
          {top}
          <div className={u.toBottom}><FeaturedPending item={first} /></div>
        </Zone>
        <div className={[u.margin, s.noGroupBody].join(" ")}>
          {children}
          {others.length > 0 && <Section title={t("home.more")}><ul className={u.rows}>{others.map((i) => <PendingRow key={i.reference?.id} item={i} />)}</ul></Section>}
          {resume}
          <Hands items={home.inGroupHands} />
          <Ways another />
        </div>
      </>
    );
  }
  return (
    <>
      <Zone feather="noGroup" closed className={[s.noGroup, waiting ? s.waiting : ""].join(" ")}>
        {top}
        <div className={s.nothing}>
          <Title as="p" size={44}>{t(waiting ? "home.groupsTurn" : "home.noGroup")}</Title>
          <p className={s.strong}>{t(waiting ? "home.groupsTurnHelp" : "home.noGroupHelp")}</p>
        </div>
      </Zone>
      <div className={[u.margin, s.noGroupBody].join(" ")}>
        {children}
        {resume}
        <Hands items={home.inGroupHands} />
        <Ways another={waiting} />
      </div>
    </>
  );
}

function Ways({ another }: { another: boolean }) {
  const t = useT();
  return (
    <div className={s.ways}>
      <ButtonLink href="/buscar-grupo" kind={another ? "quiet" : "primary"} arrow>{t(another ? "home.findAnother" : "home.findGroup")}</ButtonLink>
      <ButtonLink href="/pronto/invitacion" kind="quiet" arrow>{t("home.haveInvitation")}</ButtonLink>
    </div>
  );
}

function useInvitedFor(invitation: PendingInvitation) {
  const t = useT();
  const locale = useLocale();
  return invitation.type === "holder"
    ? t("home.invitedHolder")
    : t("home.invitedGuardian", { names: joinNames(locale, invitation.people.map((p) => p.name)) });
}

function Invited({ invitation }: { invitation: PendingInvitation }) {
  const t = useT();
  return (
    <div className={s.invitation}>
      <p className={s.who}>{t("home.invitedBy")}</p>
      <Title as="p" size={52}>{shortName(invitation.groupName)}</Title>
      <p className={s.strong}>{useInvitedFor(invitation)}</p>
    </div>
  );
}

function InvitationRow({ invitation }: { invitation: PendingInvitation }) {
  return (
    <li>
      <Row href={`/invitaciones/${invitation.id}`} lead={<RowIcon name="people" />} title={shortName(invitation.groupName)} detail={useInvitedFor(invitation)} />
    </li>
  );
}
