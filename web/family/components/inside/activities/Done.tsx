"use client";

import type { ComponentProps } from "react";
import { useLocale, useT } from "@/components/Locale";
import { spanSentence } from "@/lib/activities/days";
import { namesOf, price, sentence, type Sentences } from "@/lib/activities/describe";
import type { FamilyActivity } from "@/lib/activities/types";
import { capital } from "@/lib/health/describe";
import { SentPage } from "../SentPage";

type Person = { name: string; isMe: boolean };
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
}) {
  const t = useT();
  const locale = useLocale();
  const { as, activity: a, people, waiting = [], left = [] } = props;
  const names = namesOf(t, locale, people);
  const total = (a.signUp?.priceCents ?? 0) * people.length;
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
        ...(as !== "again" && total > 0 ? [{ icon: "euro", text: t("signUp.toPay", { total: price(locale, total) }) } as const] : []),
        { icon: "again", text: t("signUp.ifChanges") },
      ];
  return <SentPage who={capital(names, locale)} title={title} help={help} points={points} button={props.button} onButton={props.onButton} />;
}
