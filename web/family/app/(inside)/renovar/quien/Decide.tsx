"use client";

import { useState } from "react";
import { AnswerPair } from "@/components/inside/AnswerPair";
import { useInside } from "@/components/inside/InsideProvider";
import { Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { weekdayDate } from "@/lib/dates";
import { shortName } from "@/lib/groups/names";
import { decidedText, isOnlyMe, namesOf, sectionText } from "@/lib/renewal/describe";
import { answerable } from "@/lib/renewal/steps";
import type { RenewalMember } from "@/lib/renewal/types";
import { useRenewal } from "../RenewalProvider";
import { NextButton, StepScreen } from "../StepScreen";
import { useSaving } from "../useSaving";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";
import s from "../renewal.module.css";

type Decision = "continues" | "not-continuing";
const saidOf = (m: RenewalMember) => m.steps.decision?.answer as Decision | undefined;

/** 32 · «¿Quién continúa?». Both answers weigh the same and neither comes chosen: only what somebody already said is. */
export function Decide() {
  const t = useT();
  const locale = useLocale();
  const { group } = useInside();
  const { renewal } = useRenewal();
  const saving = useSaving();
  const [chosen, setChosen] = useState<Record<string, Decision | undefined>>({});
  const mine = answerable(renewal.members);
  const others = renewal.members.filter((m) => !mine.includes(m));
  const onlyMe = isOnlyMe(renewal.members);
  const answerOf = (m: RenewalMember) => (m.member.id in chosen ? chosen[m.member.id] : saidOf(m));
  const left = mine.filter((m) => !answerOf(m));
  const next = () => void saving.send(mine.filter((m) => answerOf(m) !== saidOf(m)).map((member) => ({ member, answer: { step: "decision", answer: answerOf(member)! } })));
  const round = renewal.roundName;

  return (
    <StepScreen
      step="decision"
      saving={saving}
      actions={<NextButton saving={saving} label={t("renewal.next")} missing={left.length === 0 ? undefined : onlyMe ? t("sign.choose") : t("renewal.answerBy", { list: namesOf(locale, left) })} onClick={next} />}
    >
      <div className={b.heading}>
        <Title as="h1" size={44}>{onlyMe ? t("renewal.whoMe", { group: shortName(group?.name ?? "").replaceAll(" ", "\u00a0") }) : t("renewal.who")}</Title>
        {onlyMe && mine[0] && <p className={u.help17}>{t(mine[0].from?.id === mine[0].to.id ? "renewal.staysMe" : "renewal.movesMe", { round, section: mine[0].to.name })}</p>}
      </div>
      {mine.map((m) => {
        const said = m.steps.decision;
        return (
          <section key={m.member.id} className={s.person}>
            {!onlyMe && (
              <div className={b.closer}>
                <Title as="h2" size={34}>{m.member.name}</Title>
                <p>{sectionText(t, m)}</p>
              </div>
            )}
            <AnswerPair<Decision>
              label={onlyMe ? t("renewal.answerMe", { round }) : t("renewal.answerFor", { name: m.member.name, round })}
              value={answerOf(m)}
              options={[{ value: "continues", label: t(onlyMe ? "renewal.continuesMe" : "renewal.continues") }, { value: "not-continuing", label: t(onlyMe ? "renewal.notContinuesMe" : "renewal.notContinues") }]}
              onChange={(value) => !saving.sending && setChosen((c) => ({ ...c, [m.member.id]: value }))}
            />
            {said && !said.by.isMe && <p className={u.help}>{decidedText(t, locale, said.by, onlyMe)}</p>}
          </section>
        );
      })}
      {others.length > 0 && (
        <ul className={b.lines}>
          {others.map((m) => (
            <li key={m.member.id} className={b.closer}>
              {!onlyMe && <Title as="h2" size={27}>{m.member.name}</Title>}
              <p className={u.help17}>{t(m.withdrawn ? (onlyMe ? "renewal.withdrawnMe" : "renewal.withdrawn") : m.status === "completed" ? "renewal.alreadyDone" : "renewal.other")}</p>
            </li>
          ))}
        </ul>
      )}
      {mine.some((m) => answerOf(m) === "not-continuing") ? (
        <p className={s.text} role="status">{t("renewal.leaves")}</p>
      ) : (
        <p className={u.help}>{t(onlyMe ? "renewal.minutesMe" : "renewal.minutes", { date: weekdayDate(locale, renewal.deadline) })}</p>
      )}
    </StepScreen>
  );
}
