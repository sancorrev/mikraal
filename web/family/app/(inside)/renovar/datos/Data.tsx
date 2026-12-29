"use client";

import { useState } from "react";
import { AnswerCard, DataLines } from "@/components/inside/AnswerCard";
import { Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { fullName, joinNames } from "@/lib/people";
import { isOnlyMe, namesOf } from "@/lib/renewal/describe";
import { placeOf } from "@/lib/renewal/load";
import { fromRenewal, STEP_PLACE } from "@/lib/renewal/places";
import { continuing } from "@/lib/renewal/steps";
import type { RenewalMember } from "@/lib/renewal/types";
import { useStepNav } from "@/lib/step-nav";
import { useRenewal } from "../RenewalProvider";
import { NextButton, StepScreen } from "../StepScreen";
import { useSaving } from "../useSaving";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";
import s from "../renewal.module.css";

type Same = "unchanged" | "changed";

/** 32 · «¿Siguen igual sus datos?», with the card of 31. What changes is sent from 30, which comes back here. */
export function Data() {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const { renewal, records } = useRenewal();
  const saving = useSaving();
  const people = continuing(renewal.members);
  const onlyMe = isOnlyMe(renewal.members);
  const seen = people.filter((m) => records[m.member.id]?.data);
  const said = (m: RenewalMember) => m.steps.data?.answer;
  const left = seen.filter((m) => !said(m));
  // All answered: it can still be looked at and changed.
  const asked = left.length > 0 ? left : seen.filter((m) => said(m) === "unchanged");
  const done = seen.filter((m) => !asked.includes(m));
  const [chosen, setChosen] = useState<Same>();
  const value = chosen ?? (left.length === 0 && asked.length > 0 ? "unchanged" : undefined);
  const carers = [...new Map(people.flatMap((m) => records[m.member.id]?.carers ?? []).map((c) => [c.personId, c])).values()];

  const answer = (given: Same | undefined) => {
    if (saving.sending) return;
    if (given !== "changed") return setChosen(given);
    const [only, ...more] = asked;
    nav.forward(more.length > 0 ? `${STEP_PLACE.data}/elegir` : fromRenewal(`/familia/${placeOf(only!)}/datos/cambiar`, "datos"));
  };
  const doneText = (m: RenewalMember) => {
    const { answer: given, by } = m.steps.data!;
    if (given === "changed") return by.isMe ? t("renewal.data.sent") : t("renewal.data.sentBy", { name: by.name });
    return by.isMe ? t("review.same") : t("renewal.data.same", { name: by.name });
  };
  return (
    <StepScreen
      step="data"
      saving={saving}
      actions={
        <NextButton
          saving={saving}
          label={t("renewal.next")}
          missing={left.length > 0 && !value ? t("sign.choose") : undefined}
          onClick={() => void saving.send(left.map((member) => ({ member, answer: { step: "data", answer: "unchanged" } })))}
        />
      }
    >
      <Title as="h1" size={44}>{t(onlyMe ? "renewal.dataMe" : "renewal.data")}</Title>
      {seen.length > 0 && (
        <AnswerCard<Same>
          title={t("renewal.data.card")}
          done={done.map((m) => ({ name: m.member.name, text: doneText(m) }))}
          value={value}
          options={[{ value: "unchanged", label: t("review.same") }, { value: "changed", label: t("review.change") }]}
          onAnswer={asked.length > 0 ? answer : undefined}
        >
          <DataLines people={seen.map((m) => ({ name: m.member.name, isMe: m.isMe, data: records[m.member.id]!.data! }))} />
        </AnswerCard>
      )}
      {people.filter((m) => !seen.includes(m)).map((m) => (
        <section key={m.member.id} className={b.closer}>
          <Title as="h2" size={27}>{m.member.name}</Title>
          <p className={u.help17}>{t("renewal.data.hidden")}</p>
        </section>
      ))}
      {seen.length > 0 && (
        <section className={b.close}>
          <Title as="h2" size={27}>{onlyMe ? t("review.guardiansMe") : t("child.guardians", { name: namesOf(locale, people) })}</Title>
          <p className={s.text}>{carers.length > 0 ? `${joinNames(locale, carers.map(fullName))}.` : t("review.noCarers")}</p>
          <p className={u.help}>{t(onlyMe ? "renewal.guardians.helpMe" : "renewal.guardians.help")}</p>
        </section>
      )}
    </StepScreen>
  );
}
