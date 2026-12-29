"use client";

import { useEffect } from "react";
import { Tick, Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { Icon, type IconName } from "@/components/ui";
import { inReviewOf, isOnlyMe, laterOf, laterText, namesOf, sectionText, unansweredOf } from "@/lib/renewal/describe";
import { RENEWAL } from "@/lib/renewal/places";
import { continuing, ready } from "@/lib/renewal/steps";
import { useStepNav } from "@/lib/step-nav";
import { useRenewal } from "../RenewalProvider";
import { NextButton, StepScreen } from "../StepScreen";
import { useSaving } from "../useSaving";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";
import s from "../renewal.module.css";

/** 32 · «¿Está todo bien?», before finishing. Finishing is the only thing that cannot be undone. */
export function Summary() {
  const t = useT();
  const locale = useLocale();
  const { renewal, records, complete } = useRenewal();
  const saving = useSaving();
  const people = ready(renewal.members);
  const others = continuing(renewal.members).filter((m) => !people.includes(m));
  const onlyMe = isOnlyMe(renewal.members);
  const { land } = useStepNav();
  const nothing = people.length === 0;
  // Something of everybody is still missing: the first page says what.
  useEffect(() => {
    if (nothing) land(RENEWAL);
  }, [nothing, land]);
  if (nothing) return null;

  const finish = () =>
    void saving.alone(async () => {
      const outcome = await complete(people);
      // Once finished there is nothing left to answer here, and the first page says so.
      const well = saving.settle(people.map((member) => ({ member })), outcome);
      if (!well && outcome.saved.length === 0 && (outcome.problem === "offline" || outcome.problem === "server")) saving.setProblem(t("renewal.finish.failed"));
    });
  return (
    <StepScreen
      step="summary"
      saving={saving}
      actions={<NextButton saving={saving} trailing="check" label={t("renewal.finish")} onClick={finish} />}
    >
      <Title as="h1" size={44}>{t("renewal.summary")}</Title>
      {people.map((m) => {
        const record = records[m.member.id];
        const inReview = inReviewOf(t, locale, m, record);
        const later = laterOf(record).map((d) => laterText(t, locale, d));
        const unanswered = unansweredOf(m);
        return (
          <section key={m.member.id} className={s.person} style={{ gap: 12 }}>
            <div className={b.closer}>
              {!onlyMe && <Title as="h2" size={34}>{m.member.name}</Title>}
              <p>{onlyMe ? t(m.from?.id === m.to.id ? "renewal.staysMe" : "renewal.movesMe", { round: renewal.roundName, section: m.to.name }) : sectionText(t, m)}</p>
            </div>
            <ul className={[s.lines, s.closeLines].join(" ")}>
              <li className={s.line}><Tick /><LineText title={t("renewal.done")} details={[t("renewal.done.what")]} /></li>
              {inReview.length > 0 && <IconLine icon="clock" title={t("renewal.inReview")} details={inReview} />}
              {later.length > 0 && <IconLine icon="document" title={t("renewal.later")} details={later} />}
              {unanswered.length > 0 && <IconLine icon="attention" title={t("renewal.unanswered")} details={unanswered} />}
            </ul>
          </section>
        );
      })}
      {others.length > 0 && <p className={u.help17}>{t("renewal.notYet", { list: namesOf(locale, others) })}</p>}
    </StepScreen>
  );
}

export function IconLine({ icon, title, details }: { icon: IconName; title: string; details: readonly string[] }) {
  return <li className={s.line}><span aria-hidden="true" className={s.lineIcon}><Icon name={icon} size={24} /></span><LineText title={title} details={details} /></li>;
}
export function LineText({ title, details }: { title: string; details: readonly string[] }) {
  return (
    <span className={s.lineText}>
      <span className={u.rowTitle}>{title}</span>
      {details.map((d) => <span key={d} className={u.rowDetail}>{d}</span>)}
    </span>
  );
}
