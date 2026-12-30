"use client";

import { useEffect, useRef, useState } from "react";
import { type InsideGroup, useInside } from "@/components/inside/InsideProvider";
import { HomeLoading } from "@/components/inside/loading";
import { AreaFailed, GroupMark, Section, Title, WithBar, Zone } from "@/components/inside/pieces";
import { PersonSelector } from "@/components/inside/PersonSelector";
import { LoadFailed, Staleness } from "@/components/inside/states";
import { useUnread } from "@/components/inside/Unread";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import { Button, ButtonLink } from "@/components/ui";
import { shortName } from "@/lib/groups/names";
import { homeApi } from "@/lib/home/client";
import { areaName } from "@/lib/home/describe";
import type { FamilyHome } from "@/lib/home/types";
import { FeaturedPending, Hands, PendingRow, Pinned } from "./rows";
import { type LoadedNext, Next, useNext } from "./Next";
import { amountsOf, type LoadedPayments, PaymentsIn, usePayments } from "./PaymentsIn";
import { useLocalDraft } from "./useLocalDraft";
import u from "@/components/inside/inside.module.css";
import s from "./home.module.css";

/** With more than these, it shows three and a button for the rest. */
const FEW = 3;
const ALL = "all";

/** «Tienes 3 cosas por hacer», and «al menos» when an area did not answer. */
function useCount({ pending: { total }, complete }: FamilyHome) {
  const t = useT();
  if (total === 1) return t(complete ? "home.todoOne" : "home.todoAtLeastOne");
  return t(complete ? "home.todoMany" : "home.todoAtLeastMany", { count: total });
}

/** 15 A · Inicio. One queue, in the server's order: the first thing big and with its button, the rest below. */
export function GroupHome({ group }: { group: InsideGroup }) {
  const t = useT();
  const [person, setPerson] = useState<string>();
  const home = useLoaded(person ?? ALL, () => homeApi.view(person), { watch: true });
  const next = useNext(person);
  const payments = usePayments(person);
  const { data } = home;
  const { know } = useUnread();
  const board = data && !data.selectedMemberId ? data.board : undefined;
  const unread = board ? board.unreadAnnouncements + board.unreadNotices : undefined;
  useEffect(() => {
    if (unread !== undefined) know(unread);
  }, [unread, know]);
  // Who was being looked at may no longer be there (another device, the kraal): back to everybody.
  const gone = Boolean(person && data && !data.people.some((p) => p.id === person));
  useEffect(() => {
    if (gone) setPerson(undefined);
  }, [gone]);

  if (!data) {
    return (
      <WithBar busy={home.loading}>
        {home.error === undefined || home.loading ? <HomeLoading group={group.name} /> : <LoadFailed error={home.error} retry={home.reload} />}
      </WithBar>
    );
  }
  return (
    <WithBar busy={home.loading}>
      <Loaded group={group} home={data} person={person} onPerson={setPerson} loading={home.loading} at={home.at} error={home.error} reload={home.reload} next={next} payments={payments} />
    </WithBar>
  );
}

function Loaded(props: {
  group: InsideGroup;
  home: FamilyHome;
  person?: string;
  onPerson: (id: string | undefined) => void;
  loading: boolean;
  /** When what is on screen came. */
  at?: string;
  error?: unknown;
  reload: () => void;
  next: LoadedNext;
  payments: LoadedPayments;
}) {
  const { home, person } = props;
  const t = useT();
  const { account } = useInside();
  const count = useCount(home);
  const [all, setAll] = useState(false);
  const rest = useRef<HTMLUListElement>(null);
  const { items, total } = home.pending;
  const amounts = amountsOf(props.payments, person);
  const [first, ...others] = items;
  const shown = all || items.length <= FEW ? others : others.slice(0, FEW - 1);
  const draft = useLocalDraft(account.id, home);
  const onlyHere = person ? undefined : draft;

  const showAll = () => {
    setAll(true);
    // On to the first of the new ones, for the keyboard and screen readers.
    requestAnimationFrame(() => rest.current?.querySelectorAll("a")[FEW - 1]?.focus());
  };

  const selector = home.showSelector && (
    <PersonSelector
      people={home.people}
      person={person}
      onPerson={(id) => {
        setAll(false);
        props.onPerson(id);
      }}
    />
  );
  const hello = (
    <Title as="h1" size={44}>{home.greetingName ? t("home.hello", { name: home.greetingName }) : t("home.helloNoName")}</Title>
  );
  const top = <GroupMark name={shortName(home.group?.name ?? props.group.name)} />;

  // What there is belongs to another choice and the new one did not load: it is not shown under the wrong name.
  if ((home.selectedMemberId ?? undefined) !== person && props.error !== undefined && !props.loading) {
    return (
      <>
        <Zone closed className={s.pending}>
          {top}
          {hello}
          {selector}
        </Zone>
        <LoadFailed error={props.error} retry={props.reload} />
      </>
    );
  }

  return (
    <>
      {first ? (
        <Zone closed className={s.pending}>
          {top}
          <div className={s.greeting}>
            {hello}
            <p className={s.strong} role="status">{count}</p>
          </div>
          {selector}
          <FeaturedPending item={first} amounts={amounts} />
        </Zone>
      ) : (
        <Zone closed className={s.upToDate}>
          {top}
          {hello}
          {selector}
          <Nothing home={home} person={person} />
        </Zone>
      )}
      <div className={[u.margin, s.body].join(" ")}>
        {(home.selectedMemberId ?? undefined) === person && <Staleness at={props.at} error={props.error} />}
        {home.unavailable.map((key) => (
          <AreaFailed key={key} title={t("home.areaFailed", { area: t(areaName(key)) })} help={t("home.areaFailedHelp")} retry={props.reload} busy={props.loading} />
        ))}
        {others.length > 0 && (
          <Section title={t("home.more")}>
            <ul ref={rest} className={u.rows}>
              {shown.map((item) => <PendingRow key={`${item.kind}-${item.reference?.id ?? item.target.referenceId}-${item.target.memberIds.join()}`} item={item} amounts={amounts} />)}
            </ul>
            {shown.length < others.length && <Button kind="quiet" onClick={showAll}>{t("home.seeAll", { count: total })}</Button>}
          </Section>
        )}
        {onlyHere && <ButtonLink href={onlyHere.step} kind="secondary">{t("application.resume")}</ButtonLink>}
        <Next of={props.next} person={person} known={home.unavailable.includes("activities")} />
        {home.board && <Pinned board={home.board} />}
        <Hands items={home.inGroupHands} />
        <PaymentsIn of={props.payments} person={person} known={home.unavailable.includes("payments")} />
      </div>
    </>
  );
}

/** «Estás al día» only if the server says so: with an area missing, that is what it says. */
function Nothing({ home, person }: { home: FamilyHome; person?: string }) {
  const t = useT();
  const who = home.people.find((p) => p.id === person);
  if (!home.upToDate) return <div className={s.nothing}><Title as="p" size={44}>{t("home.somethingMissing")}</Title></div>;
  const title = !who ? t("home.upToDate") : who.isMe ? t("home.upToDateMe") : t("home.upToDateOne", { name: who.name });
  return (
    <div className={s.nothing} role="status">
      <Title as="p" size={who ? 44 : 52}>{title}</Title>
      <p className={[s.strong, s.short].join(" ")}>{t(who ? "home.upToDateOneHelp" : "home.upToDateHelp")}</p>
    </div>
  );
}
