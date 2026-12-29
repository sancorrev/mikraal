"use client";

import { Highlighted, Tick, Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { ButtonLink } from "@/components/ui";
import { weekdayDate } from "@/lib/dates";
import { joinNames } from "@/lib/people";
import { isOnlyMe, namesOf, STEP_TITLE } from "@/lib/renewal/describe";
import { continuing, isLeft } from "@/lib/renewal/steps";
import type { RenewalMember, RenewalStepName } from "@/lib/renewal/types";
import { useRenewal } from "./RenewalProvider";
import { StepTop } from "./StepScreen";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";
import s from "./renewal.module.css";

/** 32 · The account has done its part and somebody else has to do the rest: who, and never why. */
export function Waiting({ left }: { left: { step: RenewalStepName; members: RenewalMember[] }[] }) {
  const t = useT();
  const locale = useLocale();
  const { renewal, steps, able } = useRenewal();
  const going = continuing(renewal.members);
  const onlyMe = isOnlyMe(renewal.members);
  const done = steps.filter((step) => !going.some((m) => isLeft(m, step, able)));
  return (
    <Screen
      gap={28}
      offlineMessage="inside.offlineShort"
      header={<StepTop step={left.at(-1)!.step} />}
      actions={<ButtonLink href="/inicio" center>{t("renewal.goHome")}</ButtonLink>}
    >
      <Title as="h1" size={44}>{t("renewal.waiting")}</Title>
      {left.map(({ step, members }) => {
        const list = namesOf(locale, members);
        if (step === "consents") {
          const who = [...new Set(members.flatMap((m) => m.whoCanSign))];
          const names = joinNames(locale, who);
          return (
            <section key={step} className={s.card}>
              <Title as="h2" size={27}>{members.length === going.length ? t("renewal.waiting.consents") : t("renewal.waiting.consentsOf", { list })}</Title>
              {who.length > 0 && <p><Highlighted text={t(who.length > 1 ? "renewal.waiting.who.many" : "renewal.waiting.who.one", { names: "{names}" })} value={names} placeholder="{names}" /></p>}
              <p className={b.small}>{t("sign.whoDecides")}</p>
            </section>
          );
        }
        return (
          <section key={step} className={s.card}>
            <Title as="h2" size={27}>{t(step === "health" ? "renewal.waiting.health" : "renewal.waiting.data", { list })}</Title>
            <p>{t(step === "health" ? "renewal.waiting.healthHelp" : "renewal.waiting.dataHelp", { list })}</p>
            <p className={b.small}>{t("renewal.waiting.decides")}</p>
          </section>
        );
      })}
      <ul className={s.lines} style={{ gap: 14 }}>
        {done.map((step) => <li key={step} className={s.line}><Tick /><span className={s.lineText}><span className={u.rowTitle}>{t(STEP_TITLE[step][onlyMe ? 1 : 0])}</span></span></li>)}
      </ul>
      <p className={s.text}>{t("renewal.waiting.deadline", { date: weekdayDate(locale, renewal.deadline) })}</p>
    </Screen>
  );
}
