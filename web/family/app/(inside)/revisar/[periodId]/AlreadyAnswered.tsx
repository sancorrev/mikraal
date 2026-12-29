"use client";

import { useEffect, useRef } from "react";
import { CloseLink } from "@/components/inside/CloseLink";
import { Title, Zone } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { ButtonLink } from "@/components/ui";
import { weekdayDateYear } from "@/lib/dates";
import { isOnlyMe, namesOf } from "@/lib/update-periods/describe";
import type { Confirmation, PeriodMember, UpdatePeriod } from "@/lib/update-periods/types";
import { EveryAnswer } from "./AnswerLines";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";
import s from "./review.module.css";

type Confirmed = PeriodMember & { confirmation: Confirmation };

/** 31 · Nothing left to answer: who did, when and what. */
export function AlreadyAnswered({ period }: { period: UpdatePeriod }) {
  const t = useT();
  const locale = useLocale();
  const title = useRef<HTMLElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus();
  }, []);
  const members = period.members.filter((m): m is Confirmed => m.confirmation !== undefined);
  const onlyMe = isOnlyMe(members);
  const by = [...new Set(members.map((m) => (m.confirmation.confirmedBy.isMe ? "" : m.confirmation.confirmedBy.name)))];
  const heading = by.length > 1 ? t("review.answered") : by[0] ? t("review.answered.by", { name: by[0] }) : t("review.answered.byMe");
  return (
    <main className={u.page}>
      <Zone feather="answered" className={s.answeredTop}>
        <CloseLink href="/inicio" onLight />
        <div className={b.sentText}>
          <p className={b.who}>{t("review.name")}</p>
          <Title as="h1" size={44} ref={title} focusable>{heading}</Title>
          {by.map((name) => {
            const of = members.filter((m) => (m.confirmation.confirmedBy.isMe ? "" : m.confirmation.confirmedBy.name) === name);
            const date = weekdayDateYear(locale, of[0]!.confirmation.confirmedAt);
            const when = onlyMe ? t("review.answered.onDate", { date }) : t("review.answered.for", { date, list: namesOf(locale, of) });
            return <p key={name} className={s.answeredHelp}>{by.length > 1 ? `${name || t("review.you")}: ${when}` : `${when} ${t("review.answered.nothing")}`}</p>;
          })}
        </div>
      </Zone>
      <div className={[u.sheet, s.answeredSheet].join(" ")}>
        <EveryAnswer members={members} answerOf={(m, block) => m.confirmation?.blocks[block]} />
        <p className={u.help17}>{t(onlyMe ? "review.answered.wrongMe" : "review.answered.wrong")}</p>
      </div>
      <div className={b.sentFoot}><ButtonLink kind="quiet" center href="/familia">{t(onlyMe ? "review.toMine" : "health.goFamily")}</ButtonLink></div>
    </main>
  );
}
