"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Checkbox } from "@/components/controls";
import { Done } from "@/components/inside/activities/Done";
import { Bar, LanguageNotice, Reading } from "@/components/inside/activities/pieces";
import { useInside } from "@/components/inside/InsideProvider";
import { RowButton, Title } from "@/components/inside/pieces";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, ButtonLink, Notice } from "@/components/ui";
import { AttemptIds, choicesOf } from "@/lib/activities/attempt";
import { activitiesApi } from "@/lib/activities/client";
import { candidates, isLive, namesOf, price, sentence, type Sentences } from "@/lib/activities/describe";
import { codeOf, whyNot } from "@/lib/activities/errors";
import { activityPlace } from "@/lib/activities/places";
import type { ActivityAuthorization, ActivityMember, FamilyActivity } from "@/lib/activities/types";
import { fullName } from "@/lib/people";
import { groupByText } from "@/lib/signatures/same-text";
import { useStepNav } from "@/lib/step-nav";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";

const ALREADY: Sentences = { one: "signUp.already", many: "signUp.alreadyMany", me: "signUp.alreadyMe", meToo: "signUp.alreadyMeToo" };
const ONLY: Sentences = { one: "activity.signUpOne", many: "activity.signUpOne", me: "activity.signUpMe", meToo: "activity.signUp" };
const OTHER: Sentences = { one: "signUp.other", many: "signUp.other", me: "signUp.otherMe", meToo: "signUp.other" };
const WAIT: Sentences = { one: "signUp.wait", many: "signUp.wait", me: "signUp.waitMe", meToo: "signUp.waitMeToo" };
const GOES: Sentences = { one: "signUp.goes", many: "signUp.goesMany", me: "signUp.goesMe", meToo: "signUp.goesMany" };
const THEN_WAITS: Sentences = { one: "signUp.thenWaits", many: "signUp.thenWaitsMany", me: "signUp.thenWaitsMe", meToo: "signUp.thenWaitsMany" };

/** With more ways of sharing the places than these, it is easier to mark again who goes. */
const FEW_WAYS = 6;

interface Loaded {
  activity: FamilyActivity;
  /** The text of each one who can still be signed up. None if there are no places: nothing is signed to wait. */
  texts: ActivityAuthorization[];
}

async function load(id: string, locale: string): Promise<Loaded> {
  const activity = await activitiesApi.view(id);
  const who = activity.signUp?.full ? [] : candidates(activity);
  return { activity, texts: await Promise.all(who.map((m) => activitiesApi.authorization(id, m.id, locale))) };
}

interface Signed {
  people: ActivityMember[];
  waiting: ActivityMember[];
  left: ActivityMember[];
  as: "place" | "waiting";
}

/** 37 · Who goes, the text and the signature, on one screen. Nobody comes marked: each one is chosen. */
export function SignUp({ id }: { id: string }) {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const loaded = useLoaded(`${id}/${locale}`, () => load(id, locale));
  const [marked, setMarked] = useState<readonly string[]>([]);
  /** Which text is on screen, when they do not all have the same one. */
  const [textOf, setTextOf] = useState<string>();
  const [notice, setNotice] = useState<MessageKey>();
  const [error, setError] = useState<MessageKey>();
  /** The places ran out while it was read: who goes and who waits. */
  const [sharing, setSharing] = useState<readonly string[]>();
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<Signed>();
  const busy = useRef(false);
  const ids = useRef(new AttemptIds());
  const { data } = loaded;
  const place = activityPlace(id);
  const toActivity = () => nav.land(place);

  if (!data) {
    return (
      <main className={u.page} aria-busy={loaded.loading}>
        <div className={u.closeOnly}><Bar href={place} name="" /></div>
        {loaded.error === undefined || loaded.loading ? <Loading like="text" /> : <LoadFailed error={loaded.error} retry={loaded.reload} messages={{ "not-found": "activity.gone" }} />}
      </main>
    );
  }
  const { activity, texts } = data;
  const can = candidates(activity);
  if (done) {
    return <Done {...done} activity={activity} button={t("activity.see")} onButton={toActivity} />;
  }

  const personOf = (memberId: string) => activity.members.find((m) => m.id === memberId)!;
  /** Reads it all again, over a reason why nothing was done. What was marked no longer counts. */
  const again = async (why: MessageKey) => {
    setMarked([]);
    setSharing(undefined);
    try {
      const now = await load(id, locale);
      loaded.replace(now);
      setNotice(why);
      window.scrollTo(0, 0);
      return now;
    } catch (failure) {
      setError(whyNot(failure).why);
      return undefined;
    }
  };
  const attempt = async (what: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    try {
      await what();
    } catch (e) {
      const { changed, why } = whyNot(e);
      if (changed) await again(why);
      else setError(why);
    }
    setSending(false);
    busy.current = false;
  };
  const join = (memberId: string) => activitiesApi.joinWaitlist(id, { id: ids.current.of("wait", memberId), memberId });

  const wait = () => attempt(async () => {
    // One at a time: whoever got in stays in, and pressing again goes on with the rest.
    for (const memberId of marked) await join(memberId);
    setDone({ as: "waiting", people: marked.map(personOf), waiting: [], left: [] });
  });

  const sign = (going: readonly string[], waiting: readonly string[] = []) => attempt(async () => {
    const text = texts.find((x) => x.memberId === going[0])!;
    try {
      await activitiesApi.signUp(id, text, going.map((memberId) => ({ id: ids.current.of("go", memberId, text.versionId, text.sha256), memberId })));
    } catch (e) {
      if (codeOf(e) !== "activity-full") throw e;
      return share([...going, ...waiting]);
    }
    const waits: string[] = [];
    // They already have their place: that one could not wait does not undo it.
    for (const memberId of waiting) await join(memberId).then(() => waits.push(memberId), () => undefined);
    setDone({ as: "place", people: going.map(personOf), waiting: waits.map(personOf), left: waiting.filter((w) => !waits.includes(w)).map(personOf) });
  });

  /** There is not a place for each of them any more. Nothing was signed. */
  const share = async (wanted: readonly string[]) => {
    const now = await activitiesApi.view(id);
    const free = now.signUp?.freePlaces ?? 0;
    if (!now.signUp?.open || now.signUp.full || free === 0) return void (await again("signUp.noneLeftHelp"));
    if (free >= wanted.length) return void (await again("signUp.taken"));
    if (choicesOf(wanted, free).length > FEW_WAYS) return void (await again(free === 1 ? "signUp.leftHelpOne" : "signUp.leftHelp"));
    loaded.replace({ ...data, activity: now });
    setSharing(wanted);
    window.scrollTo(0, 0);
  };

  if (can.length === 0) return <NobodyLeft activity={activity} notice={notice} />;

  if (sharing) {
    const free = activity.signUp!.freePlaces!;
    return (
      <main className={u.page}>
        <div className={a.form}>
          <Bar href={place} name={activity.title} />
          <div className={a.block}>
            <Title as="h1" size={44}>{free === 1 ? t("signUp.oneLeft") : t("signUp.someLeft", { count: free })}</Title>
            <p>{t("signUp.leftHelp")} {t(activity.members.some((m) => m.signup?.status === "accepted") ? "signUp.notSigned" : "signUp.nobodyYet")}</p>
          </div>
          {error && <Notice>{t(error)}</Notice>}
          <ul className={a.rows}>
            {choicesOf(sharing, free).map((going) => {
              const waiting = sharing.filter((x) => !going.includes(x));
              return (
                <li key={going.join()}>
                  <RowButton
                    plain={false}
                    busy={sending}
                    onClick={() => void sign(going, waiting)}
                    title={sentence(t, locale, GOES, going.map(personOf))}
                    detail={sentence(t, locale, THEN_WAITS, waiting.map(personOf))}
                  />
                </li>
              );
            })}
          </ul>
          <button type="button" className={a.link} onClick={toActivity}>{t("signUp.later")}</button>
        </div>
      </main>
    );
  }

  const full = Boolean(activity.signUp?.full);
  const groups = groupByText(texts);
  const group = groups.find((g) => g.some((x) => x.memberId === textOf)) ?? groups[0] ?? [];
  const asked = full ? can : group.map((x) => personOf(x.memberId));
  const going = activity.members.filter((m) => m.signup?.status === "accepted");
  const only = asked.length === 1 ? asked[0] : undefined;
  // One person has nothing to mark: opening this screen already says who.
  const chosen = only ? [only.id] : asked.map((m) => m.id).filter((x) => marked.includes(x));
  const mark = (memberId: string, on: boolean) => {
    if (busy.current) return;
    setError(undefined);
    setMarked((m) => (on ? [...m.filter((x) => x !== memberId), memberId] : m.filter((x) => x !== memberId)));
  };
  return (
    <main className={u.page}>
      <div className={a.form}>
        <Bar href={place} name={activity.title} />
        {notice && <Notice>{t(notice)}</Notice>}
        <div className={a.block}>
          <Title as="h1" size={44}>{only && !full ? sentence(t, locale, ONLY, [only]) : t(full ? "signUp.whoWaits" : "signUp.who")}</Title>
          {full && <p>{t("signUp.whoWaitsHelp")}</p>}
          {!full && going.length > 0 && <p>{sentence(t, locale, ALREADY, going)}</p>}
        </div>
        {!only && (
          <section className={a.marks} aria-label={t(full ? "signUp.whoWaits" : "signUp.who")}>
            {asked.map((m) => <Checkbox key={m.id} label={m.isMe ? t("home.me") : m.name} checked={marked.includes(m.id)} onChange={(v) => mark(m.id, v)} />)}
          </section>
        )}
        {group[0] && (
          <section className={a.block}>
            <Title as="h2" size={27}>{t("signUp.read")}</Title>
            <LanguageNotice language={group[0].language} />
            <Reading text={group[0].text} language={group[0].language} />
          </section>
        )}
        {groups.filter((g) => g !== group).map((g) => (
          <button
            key={g[0]!.memberId}
            type="button"
            className={a.link}
            onClick={() => {
              setMarked([]);
              setError(undefined);
              setTextOf(g[0]!.memberId);
              window.scrollTo(0, 0);
            }}
          >
            {sentence(t, locale, OTHER, g.map((x) => personOf(x.memberId)))}
          </button>
        ))}
      </div>
      {full
        ? <WaitAction chosen={chosen.map(personOf)} error={error} sending={sending} onWait={() => void wait()} />
        : <SignAction activity={activity} chosen={chosen.map(personOf)} error={error} sending={sending} onSign={() => void sign(chosen)} />}
    </main>
  );
}

/** What it costs and the signature, after the text. It says who is signed for each time it changes. */
function SignAction(props: { activity: FamilyActivity; chosen: readonly ActivityMember[]; error?: MessageKey; sending: boolean; onSign: () => void }) {
  const t = useT();
  const locale = useLocale();
  const online = useOnline();
  const { account } = useInside();
  const { chosen, sending } = props;
  const cents = props.activity.signUp?.priceCents ?? 0;
  const names = namesOf(t, locale, chosen);
  const onlyMe = chosen.length === 1 && chosen[0]!.isMe;
  return (
    <div className={a.afterText}>
      {!online && <Notice>{t("sign.offline")}</Notice>}
      {props.error && <Notice>{t(props.error)}</Notice>}
      {chosen.length === 0 ? <Button kind="disabled">{t("signUp.mark")}</Button> : (
        <>
          {cents > 0 && (
            <p className={a.total} role="status">
              <span>{chosen.length > 1 ? t("signUp.totalMany", { count: chosen.length, price: price(locale, cents) }) : onlyMe ? t("signUp.totalMe") : t("signUp.total", { names })}</span>
              <Title as="span" size={27}>{price(locale, cents * chosen.length)}</Title>
            </p>
          )}
          <Button kind={online ? "primary" : "disabled"} trailing="pencil" aria-busy={sending} onClick={props.onSign}>
            {sending ? t("common.busy") : onlyMe ? t("sign.sign") : t("sign.signFor", { names })}
          </Button>
          <p className={u.help}>{t(cents > 0 ? "signUp.signAsToPay" : "signUp.signAs", { name: fullName({ name: account.name ?? "", surnames: account.surnames ?? "" }) })}</p>
        </>
      )}
    </div>
  );
}

/** Nothing is signed to wait. */
function WaitAction(props: { chosen: readonly ActivityMember[]; error?: MessageKey; sending: boolean; onWait: () => void }) {
  const t = useT();
  const locale = useLocale();
  const online = useOnline();
  const { chosen, sending } = props;
  return (
    <div className={a.foot}>
      {!online && <Notice>{t("activity.offline")}</Notice>}
      {props.error && <Notice>{t(props.error)}</Notice>}
      {chosen.length === 0
        ? <Button kind="disabled">{t("signUp.markWaits")}</Button>
        : <Button kind={online ? "primary" : "disabled"} center aria-busy={sending} onClick={props.onWait}>{sending ? t("common.busy") : sentence(t, locale, WAIT, chosen)}</Button>}
    </div>
  );
}

/** Everybody already has an answer, or it is no longer possible. */
function NobodyLeft({ activity, notice }: { activity: FamilyActivity; notice?: MessageKey }) {
  const t = useT();
  const { signUp, status, members } = activity;
  const why: MessageKey | undefined = notice ?? (status === "cancelled" ? "signUp.cancelled" : signUp && !signUp.open && !members.some((m) => isLive(m.signup?.status)) ? "signUp.closed" : undefined);
  return (
    <main className={u.page}>
      <div className={a.form}>
        <Bar href={activityPlace(activity.id)} name={activity.title} />
        <Title as="h1" size={44}>{t("signUp.nothing")}</Title>
        {why ? <Notice>{t(why)}</Notice> : <p>{t("signUp.nothingHelp")}</p>}
      </div>
      <div className={a.foot}><ButtonLink href={activityPlace(activity.id)} center>{t("activity.see")}</ButtonLink></div>
    </main>
  );
}
