"use client";

import type { ReactNode } from "react";
import { Edited, Empty, Tick } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { weekdayDateYear } from "@/lib/dates";
import { joinNames } from "@/lib/people";
import { answerText, blockTitle, namesOf } from "@/lib/update-periods/describe";
import { byAnswer, TOGETHER } from "@/lib/update-periods/review";
import type { Block, Confirmation, HealthBlockAnswer, PeriodMember } from "@/lib/update-periods/types";
import u from "@/components/inside/inside.module.css";
import s from "./review.module.css";

type AnswerOf = (m: PeriodMember, block: Block) => HealthBlockAnswer | undefined;

/** «Sigue igual», or a line for each different answer, with whose it is. */
export function AnswerLines({ block, members, answerOf }: { block: Block; members: readonly PeriodMember[]; answerOf: (m: PeriodMember) => HealthBlockAnswer | undefined }) {
  const t = useT();
  const locale = useLocale();
  const groups = byAnswer(members, answerOf);
  return groups.map((g) => {
    const text = answerText(t, block, g.answer, g.members[0]!, g.members[0]!.confirmation?.confirmedBy.isMe);
    return <span key={g.answer} className={s.eachAnswer}>{groups.length === 1 ? text : `${namesOf(locale, g.members)}: ${text}`}</span>;
  });
}

export function AnswerMark({ answer }: { answer: HealthBlockAnswer }) {
  if (answer === "changed") return <Edited />;
  return answer === "not-filled" ? <Empty /> : <Tick />;
}

/** A line of a list of answers, with its mark or nothing before it. */
export function Line({ title, detail, mark }: { title: string; detail: ReactNode; mark?: HealthBlockAnswer }) {
  return (
    <li className={s.line}>
      {mark && <AnswerMark answer={mark} />}
      <span className={u.grow}>
        <span className={u.rowTitle}>{title}</span>
        <span className={u.rowDetail}>{detail}</span>
      </span>
    </li>
  );
}

/** Everything that was answered, block by block. `apart`, each one's health on its own, as it was answered. */
export function EveryAnswer({ members, answerOf, apart }: { members: readonly PeriodMember[]; answerOf: AnswerOf; apart?: boolean }) {
  const t = useT();
  const locale = useLocale();
  const markOf = (block: Block, of: readonly PeriodMember[]) => (of.some((m) => answerOf(m, block) === "changed") ? "changed" : "unchanged");
  const health = byAnswer(members, (m) => answerOf(m, "health"));
  const healthTitle = (of: readonly PeriodMember[]) => (of.every((m) => m.isMe) ? t("health.ofMe") : t("review.health.of", { list: joinNames(locale, of.map((m) => t("review.health.name", { name: m.member.name }))) }));
  return (
    <ul className={s.answers}>
      {TOGETHER.map((block) => (
        <Line key={block} mark={markOf(block, members)} title={blockTitle(t, locale, block, members)} detail={<AnswerLines block={block} members={members} answerOf={(m) => answerOf(m, block)} />} />
      ))}
      {health.flatMap((g) =>
        // The one who reviews it depends on the section.
        (apart || g.answer === "changed" ? g.members.map((m) => [m]) : [g.members]).map((of) => (
          <Line key={of[0]!.member.id} mark={g.answer} title={healthTitle(of)} detail={answerText(t, "health", g.answer, of[0]!, of[0]!.confirmation?.confirmedBy.isMe)} />
        )),
      )}
    </ul>
  );
}

/** «Nora · Sergio ya ha respondido, el sáb 14 nov 2026», beside what is left. */
export function AnsweredLine({ member, confirmation }: { member: PeriodMember; confirmation: Confirmation }) {
  const t = useT();
  const locale = useLocale();
  const { name, isMe } = confirmation.confirmedBy;
  const date = weekdayDateYear(locale, confirmation.confirmedAt);
  return <Line mark="unchanged" title={member.member.name} detail={isMe ? t("review.answeredByMe", { date }) : t("review.answeredBy", { name, date })} />;
}
