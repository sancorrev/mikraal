"use client";

import { useRef, useState, type ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Done } from "@/components/inside/activities/Done";
import { Facts, Top, useFacts } from "@/components/inside/activities/pieces";
import { Initial, Section, Title } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { Button, ButtonLink, Icon, Notice } from "@/components/ui";
import { AttemptIds } from "@/lib/activities/attempt";
import { activitiesApi } from "@/lib/activities/client";
import { asksOf, candidates, isLive, kindAndWho, memberState, namesOf, price, sentence, type Sentences } from "@/lib/activities/describe";
import { shortWeekday, span } from "@/lib/activities/days";
import { whyNot } from "@/lib/activities/errors";
import { answerPlace, CALENDAR, CALENDAR_MONTH, cancelPlace, signUpPlace } from "@/lib/activities/places";
import type { ActivityMember, FamilyActivity } from "@/lib/activities/types";
import { dayMonth, weekdayDate } from "@/lib/dates";
import { useActivityPayments } from "@/components/inside/payments/useActivityPayments";
import { activityPaymentState, type ActivityPayments } from "@/lib/payments/describe";
import { paymentPlace, PAYMENTS } from "@/lib/payments/places";
import type { FamilyPayment } from "@/lib/payments/types";
import { eitherOf, joinNames } from "@/lib/people";
import Link from "next/link";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";

const TOP = { href: CALENDAR, also: CALENDAR_MONTH, label: "calendar.back", back: true } as const;

const NO_PLACES: Sentences = { one: "activity.noPlacesHelp", many: "activity.noPlacesHelp", me: "activity.noPlacesHelpMe", meToo: "activity.noPlacesHelpMeToo" };
const SIGN_UP: Sentences = { one: "activity.signUpOne", many: "activity.signUpOne", me: "activity.signUpMe", meToo: "activity.signUp" };

/** 36 · An activity: when, where, how each one of the family is, and one thing to do at most. */
export function ActivityDetail({ id }: { id: string }) {
  const t = useT();
  const loaded = useLoaded(id, () => activitiesApi.view(id), { watch: true });
  const { data } = loaded;
  const wait = useJoinAtOnce(id, loaded.reload);
  const payments = useActivityPayments(id, data);
  if (data && wait.joined) {
    return <Done as="waiting" activity={data} people={[wait.joined]} button={t("activity.see")} onButton={wait.close} />;
  }
  if (!data) {
    return (
      <main className={u.page} aria-busy={loaded.loading}>
        <Top {...TOP} name={t("calendar.title")}>{null}</Top>
        {loaded.error === undefined || loaded.loading ? <Loading like="card" /> : <LoadFailed error={loaded.error} retry={loaded.reload} messages={{ "not-found": "activity.gone" }} />}
      </main>
    );
  }
  return <Shown activity={data} at={loaded.at} error={loaded.error} busy={loaded.loading} wait={wait} payments={payments} />;
}

/** With one person who can wait, one press is enough: nothing is signed and nothing has to be chosen. */
function useJoinAtOnce(id: string, reload: () => void) {
  const [joined, setJoined] = useState<ActivityMember>();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<MessageKey>();
  const busy = useRef(false);
  const ids = useRef(new AttemptIds());
  const join = async (member: ActivityMember) => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setProblem(undefined);
    try {
      await activitiesApi.joinWaitlist(id, { id: ids.current.of(member.id), memberId: member.id });
      setJoined(member);
    } catch (e) {
      const { changed, why } = whyNot(e);
      setProblem(why);
      if (changed) reload();
    }
    setSending(false);
    busy.current = false;
  };
  const close = () => {
    // Whoever leaves the list and joins again is another signup.
    ids.current = new AttemptIds();
    setJoined(undefined);
    reload();
    window.scrollTo(0, 0);
  };
  return { joined, sending, problem, join, close };
}

function Shown(props: { activity: FamilyActivity; at?: string; error?: unknown; busy: boolean; wait: ReturnType<typeof useJoinAtOnce>; payments: ActivityPayments }) {
  const t = useT();
  const locale = useLocale();
  const { activity, payments } = props;
  const { signUp } = activity;
  const cancelled = activity.status === "cancelled";
  const facts = useFacts(activity, { organizer: true });
  const can = candidates(activity);
  const full = Boolean(signUp?.open && signUp.full);
  const someone = activity.members.some((m) => isLive(m.signup?.status));
  const others = activity.members.filter((m) => m.called && !m.canSignUp && !isLive(m.signup?.status));
  const showFamily = Boolean(signUp && !cancelled && (signUp.open || someone));
  const missed = signUp && !signUp.open && !cancelled ? activity.members.filter((m) => m.called && m.canSignUp && !isLive(m.signup?.status)) : [];

  const pair = signUp?.open && !signUp.full && (signUp.until || signUp.freePlaces !== undefined) && (
    <dl className={a.pair}>
      {signUp.until && <Datum label={t("activity.until")} value={`${shortWeekday(locale, signUp.until)} ${dayMonth(locale, signUp.until)}`} />}
      {signUp.freePlaces !== undefined && (
        <Datum
          label={t(signUp.freePlaces === 1 ? "activity.leftOne" : "activity.left")}
          value={signUp.freePlaces === 1 ? t("activity.placesOne") : t("activity.places", { count: signUp.freePlaces })}
        />
      )}
    </dl>
  );
  const family = showFamily && <Family activity={activity} others={signUp?.open ? others : []} payments={payments} />;
  // Who is going, or who can decide it, is what the person came for.
  const familyFirst = someone;
  const closed = missed.length > 0 && <Closed activity={activity} missed={missed} />;
  return (
    <main className={u.page} aria-busy={props.busy}>
      <Top {...TOP} name={t("calendar.title")}>
        <div className={a.heading}>
          <Title as="h1" size={44}>{activity.title}</Title>
          <Title as="p" size={27}>{span(t, locale, activity.dates)}</Title>
          <p className={a.strong}>{kindAndWho(t, locale, activity)}</p>
        </div>
        {cancelled && <p className={a.sign}><Icon name="ban" /><span>{t("activity.cancelled")}</span></p>}
      </Top>
      <div className={[u.margin, a.body].join(" ")}>
        <Staleness at={props.at} error={props.error} />
        {cancelled && <p>{t("activity.cancelledHelp")}</p>}
        {full && can.length > 0 && (
          <div className={[a.card, a.lila].join(" ")}>
            <Title as="h2" size={27}>{t("activity.noPlaces")}</Title>
            <p>{sentence(t, locale, NO_PLACES, can)}</p>
          </div>
        )}
        {familyFirst && family}
        {closed}
        {facts.length > 0 && <Facts facts={facts} />}
        {!cancelled && !signUp && <p className={[a.card, a.semibold].join(" ")}>{t("activity.noSignUp")}</p>}
        {!familyFirst && others.length > 0 && family}
        {pair}
        {!familyFirst && others.length === 0 && family}
        {!cancelled && activity.description && <Section title={t("activity.what")}><p className={a.said}>{activity.description}</p></Section>}
        {!cancelled && activity.whatToBring && <Section title={t("activity.bring")}><p className={a.said}>{activity.whatToBring}</p></Section>}
      </div>
      <Foot activity={activity} candidates={can} wait={props.wait} toPay={payments.toPay} />
    </main>
  );
}

function Datum({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><Title as="dd" size={27}>{value}</Title></div>;
}

/** Each one of mine, with what can be undone beside their name. */
function Family({ activity, others, payments }: { activity: FamilyActivity; others: readonly ActivityMember[]; payments: ActivityPayments }) {
  const t = useT();
  const locale = useLocale();
  const { members } = activity;
  const onlyMe = members.length === 1 && members[0]!.isMe;
  return (
    <section className={a.block}>
      <Title as="h2" size={27}>{t(onlyMe ? "activity.mine" : "activity.family")}</Title>
      <ul className={[a.people, members.some((m) => m.signup?.status === "accepted") ? a.withPlace : ""].join(" ")}>
        {members.map((m) => {
          const state = memberState(t, locale, m, activity);
          const paying = m.signup?.status === "accepted" ? activityPaymentState(t, locale, payments, m.id) : undefined;
          const name = m.isMe ? t("home.me") : m.name;
          return (
            <li key={m.id} className={[a.person, m.signup?.status === "accepted" ? a.going : ""].join(" ")}>
              <Initial>{name.charAt(0)}</Initial>
              <span className={a.text}>
                <span className={a.title}>{name}</span>
                <span className={a.soft}>{state.icon && <Icon name={state.icon} size={18} />}<span>{state.text}</span></span>
                {paying && <span className={a.soft}><Icon name={paying.icon} size={18} /><span>{paying.text}</span></span>}
              </span>
              <Undo activity={activity} member={m} />
            </li>
          );
        })}
      </ul>
      {members.some((m) => m.signup?.status === "waiting") && <p>{t("activity.waitingHelp")}</p>}
      {others.map((m) => <WhoCan key={m.id} member={m} />)}
    </section>
  );
}

function Undo({ activity, member }: { activity: FamilyActivity; member: ActivityMember }) {
  const t = useT();
  const { signup } = member;
  // An offered place is refused where it is accepted, with what it means.
  if (!signup?.canCancel || !member.canSignUp || signup.status === "place-offered") return null;
  const waits = signup.status === "waiting";
  const label = waits
    ? t(member.isMe ? "activity.leaveListMine" : "activity.leaveListOf", { name: member.name })
    : t(member.isMe ? "activity.cancelMine" : "activity.cancelOf", { name: member.name });
  return <Link href={cancelPlace(activity.id, member.id)} aria-label={label} className={a.link}>{t(waits ? "activity.leaveList" : "activity.cancel")}</Link>;
}

/** Never why this account cannot: who can, and who to talk to. */
function WhoCan({ member: { name, whoCanSign } }: { member: ActivityMember }) {
  const t = useT();
  const locale = useLocale();
  const many = whoCanSign.length > 1;
  const none = whoCanSign.length === 0;
  return (
    <p className={a.card}>
      <span className={a.semibold}>{none ? t("activity.nobodyCan", { name }) : t(many ? "activity.whoCanMany" : "activity.whoCan", { names: joinNames(locale, whoCanSign) })}</span>
      <span>{none ? t("activity.nobodyCanHelp") : t(many ? "activity.whoCanHelpMany" : "activity.whoCanHelp", { name })}</span>
    </p>
  );
}

/** Too late to do it from here, and who still can. */
function Closed({ activity, missed }: { activity: FamilyActivity; missed: readonly ActivityMember[] }) {
  const t = useT();
  const locale = useLocale();
  const { closedReason, until } = activity.signUp!;
  if (closedReason !== "deadline-passed" || !until) {
    return (
      <div className={a.card}>
        <Title as="h2" size={27}>{t("activity.closedStarted")}</Title>
        {closedReason === "started" && <p>{t("activity.closedStartedHelp")}</p>}
      </div>
    );
  }
  const me = missed.some((m) => m.isMe);
  const key = me ? (missed.length > 1 ? "activity.closedHelpMeToo" : "activity.closedHelpMe") : missed.length > 1 ? "activity.closedHelpMany" : "activity.closedHelp";
  return (
    <div className={a.card}>
      <Title as="h2" size={27}>{t("activity.closed", { date: weekdayDate(locale, until) })}</Title>
      <p>{t(key, { names: namesOf(t, locale, missed), either: eitherOf(locale, missed.map((m) => m.name)) })}</p>
    </div>
  );
}

/** The one thing to do. What waits for a signature goes first, and then whoever is not signed up. */
function Foot({ activity, candidates: can, wait, toPay }: { activity: FamilyActivity; candidates: ActivityMember[]; wait: ReturnType<typeof useJoinAtOnce>; toPay: readonly FamilyPayment[] }) {
  const t = useT();
  const locale = useLocale();
  const { id, signUp, members } = activity;
  const asks = activity.status !== "cancelled" && members.some(asksOf);
  // Only what waits for a transfer: one that needs another proof is not paid again, and says so beside its name.
  const due = toPay.filter((p) => p.status === "pending");
  const second = asks || due.length > 0;
  const kind = second ? "quiet" : "primary";
  let signingUp: ReactNode;
  if (can.length > 0 && signUp?.full) {
    if (!signUp.waitlist) signingUp = undefined;
    else if (can.length > 1) signingUp = <ButtonLink href={signUpPlace(id)} kind={kind} arrow={!second} center={second}>{t("activity.joinWaitlist")}</ButtonLink>;
    else {
      signingUp = (
        <Button kind={kind} arrow={!second} center={second} aria-busy={wait.sending} onClick={() => void wait.join(can[0]!)}>
          {wait.sending ? t("common.busy") : t(can[0]!.isMe ? "activity.joinWaitlistMe" : "activity.joinWaitlist")}
        </Button>
      );
    }
  } else if (can.length > 0) {
    // With everybody still to decide, the names are on the next screen.
    const all = can.length > 1 && can.length === members.filter((m) => m.called).length;
    signingUp = <ButtonLink href={signUpPlace(id)} kind={kind} arrow={!second} center={second}>{all ? t("activity.signUp") : sentence(t, locale, SIGN_UP, can)}</ButtonLink>;
  }
  if (!second && !signingUp) return wait.problem ? <div className={a.foot}><Notice>{t(wait.problem)}</Notice></div> : null;
  return (
    <div className={a.foot}>
      {wait.problem && <Notice>{t(wait.problem)}</Notice>}
      {asks && <ButtonLink href={answerPlace(id)} arrow>{t("home.readAndSign")}</ButtonLink>}
      {due.length > 0 && (
        <ButtonLink href={due.length === 1 ? paymentPlace(due[0]!.id) : PAYMENTS} kind={asks ? "quiet" : "primary"} arrow={!asks} center={asks}>
          {t("payment.pay", { amount: price(locale, due.reduce((sum, p) => sum + p.amountCents, 0)) })}
        </ButtonLink>
      )}
      {signingUp}
    </div>
  );
}
