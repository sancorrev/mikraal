"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Done, type DoneAs } from "@/components/inside/activities/Done";
import { Bar, Facts, LanguageNotice, Reading, Top, useFacts } from "@/components/inside/activities/pieces";
import { useInside } from "@/components/inside/InsideProvider";
import { Title } from "@/components/inside/pieces";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, ButtonLink, Icon, Notice } from "@/components/ui";
import { AttemptIds } from "@/lib/activities/attempt";
import { activitiesApi } from "@/lib/activities/client";
import { span, untilMoment } from "@/lib/activities/days";
import { ASKS, asksOf, namesOf, sentence, type Asks, type Sentences } from "@/lib/activities/describe";
import { whyNot } from "@/lib/activities/errors";
import { activityPlace, CALENDAR, CALENDAR_MONTH, cancelPlace } from "@/lib/activities/places";
import type { ActivityAuthorization, ActivityMember, FamilyActivity } from "@/lib/activities/types";
import { fullName } from "@/lib/people";
import { groupByText } from "@/lib/signatures/same-text";
import { useStepNav } from "@/lib/step-nav";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";

interface Loaded {
  activity: FamilyActivity;
  /** What is answered now: one kind of thing, the same text, and whom it is for. */
  asked?: { what: Asks; people: ActivityMember[]; text: ActivityAuthorization };
}

/** An offer is one person's and runs out: the first to end goes first, on its own. */
const byEnd = (x: ActivityMember, y: ActivityMember) => (x.signup?.offeredUntil ?? "").localeCompare(y.signup?.offeredUntil ?? "");

async function load(id: string, locale: string): Promise<Loaded> {
  const activity = await activitiesApi.view(id);
  if (activity.status === "cancelled") return { activity };
  const what = ASKS.find((x) => activity.members.some((m) => asksOf(m) === x));
  if (!what) return { activity };
  const all = activity.members.filter((m) => asksOf(m) === what);
  const those = what === "offered" ? all.sort(byEnd).slice(0, 1) : all;
  const texts = await Promise.all(those.map((m) => activitiesApi.authorization(id, m.id, locale)));
  const same = groupByText(texts)[0]!;
  return { activity, asked: { what, text: same[0]!, people: those.filter((m) => same.some((x) => x.memberId === m.id)) } };
}

const TITLE: Record<Asks, Sentences> = {
  offered: { one: "answer.offered", many: "answer.offered", me: "answer.offeredMe", meToo: "answer.offered" },
  "to-sign": { one: "answer.toSign", many: "answer.toSign", me: "answer.toSignMe", meToo: "answer.toSignMe" },
  "to-sign-again": { one: "answer.again", many: "answer.again", me: "answer.again", meToo: "answer.again" },
};
const HELP: Record<Asks, Sentences> = {
  offered: { one: "answer.offeredHelp", many: "answer.offeredHelp", me: "answer.offeredHelpMe", meToo: "answer.offeredHelp" },
  "to-sign": { one: "answer.toSignHelp", many: "answer.toSignHelpMany", me: "answer.toSignHelpMe", meToo: "answer.toSignHelpMany" },
  "to-sign-again": { one: "answer.againHelp", many: "answer.againHelpMany", me: "answer.againHelpMe", meToo: "answer.againHelpMany" },
};
const DONE: Record<Asks, DoneAs> = { offered: "place", "to-sign": "allowed", "to-sign-again": "again" };

/** 37 · What the group asks the family to sign: an offered place, what the kraal signed up, or signing again what changed. */
export function Answer({ id }: { id: string }) {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const loaded = useLoaded(`${id}/${locale}`, () => load(id, locale));
  const [notice, setNotice] = useState<MessageKey>();
  const [error, setError] = useState<MessageKey>();
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<{ as: DoneAs; people: ActivityMember[]; next: string }>();
  const busy = useRef(false);
  const ids = useRef(new AttemptIds());
  const { data } = loaded;

  if (!data) {
    return (
      <main className={u.page} aria-busy={loaded.loading}>
        <div className={u.closeOnly}><Bar href={activityPlace(id)} name="" /></div>
        {loaded.error === undefined || loaded.loading ? <Loading like="text" /> : <LoadFailed error={loaded.error} retry={loaded.reload} messages={{ "not-found": "activity.gone" }} />}
      </main>
    );
  }
  const { activity, asked } = data;
  if (done) {
    return (
      <Done
        as={done.as}
        activity={activity}
        people={done.people}
        button={done.next || t("calendar.see")}
        goesOn={Boolean(done.next)}
        onButton={() => {
          setNotice(undefined);
          setDone(undefined);
          if (!done.next) return nav.land(CALENDAR, CALENDAR_MONTH);
          window.scrollTo(0, 0);
        }}
      />
    );
  }
  if (!asked) return <NothingToSign activity={activity} notice={notice} />;

  const { what, people, text } = asked;
  const names = namesOf(t, locale, people);
  const onlyMe = people.length === 1 && people[0]!.isMe;
  const sign = async () => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    try {
      // Each one is a signup with its own evidence. If the connection drops halfway, pressing again goes on with the rest.
      for (const { signup } of people) await activitiesApi.authorize(signup!.id, text, ids.current.of(signup!.id, text.versionId, text.sha256));
      // Somebody else may still be waiting for an answer to the same activity.
      const now = await load(id, locale).catch((): Loaded => ({ activity }));
      loaded.replace(now);
      setDone({ as: DONE[what], people, next: now.asked ? t("answer.next") : "" });
    } catch (e) {
      const { changed, why } = whyNot(e);
      if (!changed) setError(why);
      else {
        await load(id, locale).then(
          (now) => {
            loaded.replace(now);
            setNotice(why);
            window.scrollTo(0, 0);
          },
          (failure: unknown) => setError(whyNot(failure).why),
        );
      }
    }
    setSending(false);
    busy.current = false;
  };

  return (
    <main className={u.page}>
      <Top href={activityPlace(id)} name={activity.title}>
        <div className={[a.heading, a.close].join(" ")}>
          <Title as="h1" size={44}>{sentence(t, locale, TITLE[what], people)}</Title>
          <p className={a.strong}>{sentence(t, locale, HELP[what], people)}</p>
        </div>
        {what === "offered" && people[0]!.signup?.offeredUntil && (
          <p className={a.sign}><Icon name="clock" /><span>{untilMoment(t, locale, people[0]!.signup.offeredUntil, activity.timeZone)}</span></p>
        )}
      </Top>
      <div className={[u.margin, a.body].join(" ")}>
        {notice && <Notice>{t(notice)}</Notice>}
        <What activity={activity} />
        <section className={a.block}>
          <Title as="h2" size={27}>{t("signUp.read")}</Title>
          <LanguageNotice language={text.language} />
          <Reading text={text.text} language={text.language} />
        </section>
      </div>
      <Action
        label={what === "offered" ? t("answer.accept") : people.length > 1 || what === "to-sign-again" ? (onlyMe ? t("sign.sign") : t("sign.signFor", { names })) : t(onlyMe ? "sign.sign" : "answer.authorize")}
        error={error}
        sending={sending}
        onSign={() => void sign()}
        refuse={<Refuse id={id} what={what} people={people} />}
      />
    </main>
  );
}

/** When, where and how much, before the text: it is what is being accepted. */
function What({ activity }: { activity: FamilyActivity }) {
  const t = useT();
  const locale = useLocale();
  const facts = useFacts(activity);
  return (
    <section className={a.block}>
      <Title as="h2" size={27}>{span(t, locale, activity.dates)}</Title>
      {facts.length > 0 && <Facts facts={facts} />}
    </section>
  );
}

/** Saying no is another screen, that tells what it means: it cannot be undone. With several, each one is said apart. */
function Refuse({ id, what, people }: { id: string; what: Asks; people: readonly ActivityMember[] }) {
  const t = useT();
  const [one, ...others] = people;
  const again = what === "to-sign-again";
  if (others.length > 0) return <ButtonLink href={activityPlace(id)} kind="quiet" center>{t(again ? "answer.someoneNoLonger" : "answer.someoneNot")}</ButtonLink>;
  const { isMe, name, id: memberId } = one!;
  const label: MessageKey = what === "offered" ? (isMe ? "answer.refuseMe" : "answer.refuse") : again ? (isMe ? "answer.noLongerMe" : "answer.noLonger") : isMe ? "answer.notGoingMe" : "answer.notGoing";
  return <ButtonLink href={cancelPlace(id, memberId)} kind="quiet" center>{t(label, { names: name })}</ButtonLink>;
}

function Action(props: { label: string; error?: MessageKey; sending: boolean; onSign: () => void; refuse: React.ReactNode }) {
  const t = useT();
  const online = useOnline();
  const { account } = useInside();
  return (
    <div className={a.afterText}>
      {!online && <Notice>{t("sign.offline")}</Notice>}
      {props.error && <Notice>{t(props.error)}</Notice>}
      <Button kind={online ? "primary" : "disabled"} trailing="pencil" aria-busy={props.sending} onClick={props.onSign}>{props.sending ? t("common.busy") : props.label}</Button>
      {props.refuse}
      <p className={u.help}>{t("signUp.signAs", { name: fullName({ name: account.name ?? "", surnames: account.surnames ?? "" }) })}</p>
    </div>
  );
}

function NothingToSign({ activity, notice }: { activity: FamilyActivity; notice?: MessageKey }) {
  const t = useT();
  const why = notice ?? (activity.status === "cancelled" ? "signUp.cancelled" : undefined);
  return (
    <main className={u.page}>
      <div className={a.form}>
        <Bar href={activityPlace(activity.id)} name={activity.title} />
        <Title as="h1" size={44}>{t("answer.nothing")}</Title>
        {why ? <Notice>{t(why)}</Notice> : <p>{t("answer.nothingHelp")}</p>}
      </div>
      <div className={a.foot}><ButtonLink href={activityPlace(activity.id)} center>{t("activity.see")}</ButtonLink></div>
    </main>
  );
}
