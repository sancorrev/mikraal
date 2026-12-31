"use client";

import type { ComponentProps } from "react";
import { useLocale, useT } from "@/components/Locale";
import { dayOfMonth, spanSentence } from "@/lib/activities/days";
import { namesOf, price, sentence, type Sentences } from "@/lib/activities/describe";
import type { FamilyActivity } from "@/lib/activities/types";
import { capital } from "@/lib/health/describe";
import { PAYMENTS } from "@/lib/payments/places";
import { useStepNav } from "@/lib/step-nav";
import { useWhoPays } from "../payments/useActivityPayments";
import { SentPage } from "../SentPage";

type Person = { id: string; name: string; isMe: boolean };
type Points = ComponentProps<typeof SentPage>["points"];

const PLACE: Sentences = { one: "signUp.done", many: "signUp.doneMany", me: "signUp.doneMe", meToo: "signUp.doneMany" };
const ALLOWED: Sentences = { one: "signUp.doneGoes", many: "signUp.doneGoesMany", me: "signUp.doneGoesMe", meToo: "signUp.doneGoesMany" };
const OUT: Sentences = { one: "signUp.takeOut", many: "signUp.takeOut", me: "signUp.takeOutMe", meToo: "signUp.takeOutMeToo" };
const THEIRS: Sentences = { one: "signUp.stillTheirs", many: "signUp.stillTheirs", me: "signUp.stillYours", meToo: "signUp.stillTheirs" };

/** What was done: they have a place, they may go, it is signed again, or they wait. */
export type DoneAs = "place" | "allowed" | "again" | "waiting";

/** 37 · Done: whose, what it means, and what is still to come. */
export function Done(props: {
  as: DoneAs;
  activity: FamilyActivity;
  people: readonly Person[];
  /** They were left waiting while the others got a place. */
  waiting?: readonly Person[];
  /** They wanted to wait and it could not be. */
  left?: readonly Person[];
  button: string;
  onButton: () => void;
  /** There is something else to sign: it goes before paying. */
  goesOn?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const { as, activity: a, people, waiting = [], left = [] } = props;
  const names = namesOf(t, locale, people);
  const total = (a.signUp?.priceCents ?? 0) * people.length;
  const pays = as !== "again" && as !== "waiting" && total > 0;
  const paying = useWhoPays(a.id, people, pays);
  const owed = paying.data && people.map((x) => paying.data!.toPay.find((p) => p.member.id === x.id)).filter((p) => p !== undefined);
  const until = owed?.length === people.length ? owed[0]!.dueDate : undefined;
  // Who pays is known, and none of them is this account's to pay.
  const somebodyElse = paying.data?.payers.length === 0;
  const toPay = {
    total: price(locale, total),
    price: price(locale, a.signUp?.priceCents ?? 0),
    date: until ? dayOfMonth(locale, until) : "",
  };
  const inParts = (a.signUp?.instalments?.length ?? 0) > 1;
  const said = inParts && until
    ? t(people.length > 1 ? "signUp.toPayManyParts" : "signUp.toPayParts", toPay)
    : people.length > 1 ? t(until ? "signUp.toPayManyUntil" : "signUp.toPayMany", toPay) : t(until ? "signUp.toPayUntil" : "signUp.toPay", toPay);
  const title = as === "waiting" ? t("signUp.doneWaiting") : as === "again" ? t("signUp.doneAgain") : sentence(t, locale, as === "allowed" ? ALLOWED : PLACE, people);
  const help = waiting.length > 0
    ? t(waiting.length > 1 ? "signUp.doneAndWaitsMany" : waiting[0]!.isMe ? "signUp.doneAndWaitsMe" : "signUp.doneAndWaits", { title: a.title, names: namesOf(t, locale, waiting) })
    : t("signUp.doneWhen", { title: a.title, when: spanSentence(t, locale, a.dates) });
  const points: Points = as === "waiting"
    ? [
        { icon: "attention", text: t("signUp.ifPlace") },
        { icon: "check", text: t("signUp.nothingSigned") },
        { icon: "close", text: sentence(t, locale, OUT, people) },
      ]
    : [
        { icon: "check", text: t("signUp.hasSignature") },
        ...(as === "again" ? [{ icon: "check", text: sentence(t, locale, THEIRS, people) } as const] : []),
        ...(left.length > 0 ? [{ icon: "alert", text: t("signUp.notWaiting", { names: namesOf(t, locale, left) }) } as const] : []),
        ...(waiting.length > 0 ? [{ icon: "attention", text: t("signUp.ifPlaceFor", { names: namesOf(t, locale, waiting) }) } as const] : []),
        ...(pays ? [{ icon: "euro", text: somebodyElse ? `${said} ${t("signUp.toPayOther")}` : said } as const] : []),
        { icon: "again", text: t("signUp.ifChanges") },
      ];
  const goOn = { label: props.button, onPress: props.onButton };
  const pay = pays && !somebodyElse ? { label: t("signUp.payNow"), onPress: () => nav.land(PAYMENTS) } : undefined;
  const [first, second] = !pay ? [goOn] : props.goesOn ? [goOn, pay] : [pay, goOn];
  return <SentPage who={capital(names, locale)} title={title} help={help} points={points} button={first!.label} onButton={first!.onPress} second={second} />;
}
