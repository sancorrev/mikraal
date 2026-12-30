"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Bar, Facts, type Fact } from "@/components/inside/activities/pieces";
import { Title } from "@/components/inside/pieces";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, ButtonLink, Notice } from "@/components/ui";
import { activitiesApi } from "@/lib/activities/client";
import { isLive, price } from "@/lib/activities/describe";
import { codeOf } from "@/lib/activities/errors";
import { activityPlace } from "@/lib/activities/places";
import type { ActivityMember, FamilyActivity, Signup } from "@/lib/activities/types";
import { weekdayDate } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { useStepNav } from "@/lib/step-nav";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";

/** Each case with its words, for somebody else and for the person themselves. */
const WORDS = {
  going: { title: ["cancel.title", "cancel.titleMe"], button: ["cancel.do", "cancel.doMe"] },
  asked: { title: ["cancel.titleNot", "cancel.titleNotMe"], button: ["cancel.doNot", "cancel.doNotMe"] },
  waiting: { title: ["cancel.titleList", "cancel.titleListMe"], button: ["cancel.doList", "cancel.doListMe"] },
} as const satisfies Record<string, Record<string, readonly [MessageKey, MessageKey]>>;

const caseOf = ({ status }: Signup): keyof typeof WORDS => (status === "waiting" ? "waiting" : status === "accepted" ? "going" : "asked");

/** 37 · Saying that somebody does not go, one person at a time and with what it means: their place goes to somebody else. */
export function Cancel({ id, memberId }: { id: string; memberId: string }) {
  const t = useT();
  const nav = useStepNav();
  const online = useOnline();
  const loaded = useLoaded(`${id}/${memberId}`, () => activitiesApi.view(id));
  const [error, setError] = useState<MessageKey>();
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const { data: activity } = loaded;
  const place = activityPlace(id);

  if (!activity) {
    return (
      <main className={u.page} aria-busy={loaded.loading}>
        <div className={u.closeOnly}><Bar href={place} name="" /></div>
        {loaded.error === undefined || loaded.loading ? <Loading like="card" /> : <LoadFailed error={loaded.error} retry={loaded.reload} messages={{ "not-found": "activity.gone" }} />}
      </main>
    );
  }
  const member = activity.members.find((m) => m.id === memberId);
  const signup = member?.signup;
  if (!member || !signup || !isLive(signup.status) || !member.canSignUp) {
    return (
      <main className={u.page}>
        <div className={a.form}>
          <Bar href={place} name={activity.title} />
          <Title as="h1" size={44}>{t("cancel.nothing")}</Title>
          <p>{t("signUp.nothingHelp")}</p>
        </div>
        <div className={a.foot}><ButtonLink href={place} center>{t("activity.see")}</ButtonLink></div>
      </main>
    );
  }

  const cancel = async () => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    try {
      await activitiesApi.cancel(signup.id);
      return nav.land(place);
    } catch (e) {
      setError(codeOf(e) === "activity-signup-closed" ? "cancel.late" : codeOf(e) === "missing-right" ? "sign.rightLost" : errorMessage(e));
    }
    setSending(false);
    busy.current = false;
  };
  const words = WORDS[caseOf(signup)];
  const mine = member.isMe ? 1 : 0;
  return (
    <main className={u.page}>
      <div className={a.form}>
        <Bar href={place} name={activity.title} />
        <Title as="h1" size={44}>{t(words.title[mine], { name: member.name })}</Title>
        <Means activity={activity} member={member} signup={signup} />
      </div>
      <div className={a.foot}>
        {!online && <Notice>{t("activity.offline")}</Notice>}
        {error && <Notice>{t(error)}</Notice>}
        {signup.canCancel
          ? <Button kind={online ? "primary" : "disabled"} center aria-busy={sending} onClick={() => void cancel()}>{sending ? t("common.busy") : t(words.button[mine])}</Button>
          : <Notice>{t("cancel.late")}</Notice>}
        <Button kind="quiet" center onClick={() => nav.leave(place)}>{t("cancel.keep")}</Button>
      </div>
    </main>
  );
}

/** What happens with their place, with the money, and whether there is a way back. */
function Means({ activity, member, signup }: { activity: FamilyActivity; member: ActivityMember; signup: Signup }) {
  const t = useT();
  const locale = useLocale();
  const { isMe, name } = member;
  const { signUp } = activity;
  const waits = signup.status === "waiting";
  const cents = signUp?.priceCents ?? 0;
  const again: Fact = !signUp?.open
    ? { icon: "ban", text: t(isMe ? "cancel.notAgainMe" : "cancel.notAgain", { name }) }
    : signUp.until
      ? { icon: "again", text: t(isMe ? "cancel.againUntilMe" : "cancel.againUntil", { name, date: weekdayDate(locale, signUp.until) }) }
      : { icon: "again", text: t(isMe ? "cancel.againMe" : "cancel.again", { name }) };
  const facts: Fact[] = [
    { icon: waits ? "clock" : "people", text: t(waits ? (isMe ? "cancel.listLostMe" : "cancel.listLost") : isMe ? "cancel.freedMe" : "cancel.freed") },
    ...(signup.status === "accepted" && cents > 0 ? [{ icon: "euro", text: t(isMe ? "cancel.paidMe" : "cancel.paid", { price: price(locale, cents) }) } as const] : []),
    again,
  ];
  return <Facts facts={facts} />;
}
