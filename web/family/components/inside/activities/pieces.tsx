"use client";

import type { ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { LANGUAGE_NAMES } from "@mikraal/common/i18n/es-ES";
import { useLocale, useT } from "@/components/Locale";
import { Icon, type IconName } from "@/components/ui";
import { dayOfMonth, timeSentence } from "@/lib/activities/days";
import { price } from "@/lib/activities/describe";
import type { FamilyActivity } from "@/lib/activities/types";
import { fullName, joinNames } from "@/lib/people";
import { paragraphs } from "@/lib/signatures/same-text";
import { CloseLink } from "../CloseLink";
import { Zone } from "../pieces";
import u from "../inside.module.css";
import s from "./activities.module.css";

/** The purple top: where it goes back to, and what the screen is about. */
export function Top(props: { href: string; label?: MessageKey; back?: boolean; also?: string; name: string; children: ReactNode }) {
  return (
    <Zone closed className={s.top}>
      <Bar {...props} onLight />
      {props.children}
    </Zone>
  );
}

/** «Back» or the cross, with the name of the place or of the activity beside it. */
export function Bar(props: { href: string; label?: MessageKey; back?: boolean; also?: string; name: string; onLight?: boolean }) {
  return (
    <div className={s.back}>
      <CloseLink href={props.href} label={props.label} back={props.back} also={props.also} onLight={props.onLight} />
      <p className={s.backName}>{props.name}</p>
    </div>
  );
}

export interface Fact {
  icon: IconName;
  text: string;
}
export function Facts({ facts }: { facts: readonly Fact[] }) {
  return (
    <ul className={s.facts}>
      {facts.map(({ icon, text }) => <li key={text} className={s.fact}><Icon name={icon} /><span>{text}</span></li>)}
    </ul>
  );
}

/** When, where, how much and, on its own screen, who organises it. */
export function useFacts(a: FamilyActivity, { organizer = false }: { organizer?: boolean } = {}): Fact[] {
  const t = useT();
  const locale = useLocale();
  const cancelled = a.status === "cancelled";
  const how = cancelled ? "cancelled" : a.type === "outing" || a.type === "camp" ? "trip" : "other";
  const time = timeSentence(t, locale, a.dates, a.timeZone, how);
  const cost = a.signUp?.priceCents;
  const parts = a.signUp?.instalments ?? [];
  return [
    ...(time ? [{ icon: "clock", text: time } as const] : []),
    ...(a.place ? [{ icon: "pin", text: a.place } as const] : []),
    ...(cancelled || cost === undefined ? [] : [{ icon: "euro", text: cost === 0 ? t("activity.free") : t(parts.length > 1 ? "activity.perPersonParts" : "activity.perPerson", { price: price(locale, cost), count: parts.length }) } as const]),
    // With more it is a list, and it is in the payment.
    ...(organizer && !cancelled && parts.length > 1 && parts.length <= 3
      ? [{ icon: "calendar", text: t("activity.parts", { parts: joinNames(locale, parts.map((x) => t("activity.partUntil", { amount: price(locale, x.amountCents), date: dayOfMonth(locale, x.dueDate) }))) }) } as const]
      : []),
    ...(organizer && !cancelled && a.organizer ? [{ icon: "person", text: t("activity.organizer", { name: fullName(a.organizer) }) } as const] : []),
  ];
}

/** The text is not in the language of the app: the group has not written it yet. */
export function LanguageNotice({ language }: { language: string }) {
  const t = useT();
  const locale = useLocale();
  if (language === locale || !(language in LANGUAGE_NAMES)) return null;
  return <p className={u.help}>{t("sign.language", { language: LANGUAGE_NAMES[language as keyof typeof LANGUAGE_NAMES] })}</p>;
}

/** The text that is signed, with its own line breaks where the day, the time and the place are. */
export function Reading({ text, language }: { text: string; language: string }) {
  return <div className={s.reading} lang={language}>{paragraphs(text).map((p, i) => <p key={i}>{p}</p>)}</div>;
}
