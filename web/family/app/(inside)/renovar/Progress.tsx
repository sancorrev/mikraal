"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CloseLink } from "@/components/inside/CloseLink";
import { Tick, Title, Zone } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { ButtonLink, Icon } from "@/components/ui";
import { weekdayDate } from "@/lib/dates";
import { actorOf, byActor, byText, decidedText, GO_ON, isOnlyMe, namesOf, reviewedText, STEP_TITLE } from "@/lib/renewal/describe";
import { STEP_PLACE } from "@/lib/renewal/places";
import { answerable, continuing, isLeft, STEPS } from "@/lib/renewal/steps";
import type { RenewalMember, RenewalStepName } from "@/lib/renewal/types";
import { useRenewal } from "./RenewalProvider";
import { LineText } from "./resumen/Summary";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";
import f from "./finished.module.css";
import s from "./renewal.module.css";

/** 32 · Coming back another day: what is done and by whom, and what is next. */
export function Progress({ at }: { at: RenewalStepName | "summary" }) {
  const t = useT();
  const locale = useLocale();
  const { renewal, steps, able } = useRenewal();
  const people = answerable(renewal.members);
  const going = continuing(renewal.members);
  const onlyMe = isOnlyMe(renewal.members);
  const actors = people.flatMap((m) => STEPS.flatMap((x) => actorOf(m, x) ?? []));
  const other = actors.find((a) => !a.isMe);
  const byOthers = other !== undefined && !actors.some((a) => a.isMe);
  const title = onlyMe ? t("renewal.goOnMe") : byOthers ? t("renewal.goOnOther", { name: other.name }) : t("renewal.goOn");

  /** Only of whom, if it is not of all of them. */
  const of = (members: readonly RenewalMember[], text: string) => (onlyMe || members.length === going.length ? text : `${namesOf(locale, members)} · ${text}`);
  const decision = () => {
    const said = people.filter((m) => m.steps.decision);
    return byActor(said, (m) => m.steps.decision?.by).map((g) => (onlyMe ? decidedText(t, locale, g.by, true) : `${namesOf(locale, g.members)} · ${decidedText(t, locale, g.by, false)}`));
  };
  const details = (step: RenewalStepName, left: readonly RenewalMember[]): string[] => {
    if (step === "decision") {
      const undecided = people.filter((m) => !m.steps.decision);
      const leaving = people.filter((m) => m.steps.decision?.answer === "not-continuing");
      return [
        ...decision(),
        ...(leaving.length > 0 ? [t(leaving.length > 1 ? "renewal.leaves.many" : "renewal.leaves.one", { list: namesOf(locale, leaving) })] : []),
        ...(undecided.length > 0 ? [t("renewal.left", { list: namesOf(locale, undecided) })] : []),
      ];
    }
    if (left.length === 0) return byActor(going, (m) => actorOf(m, step)).map((g) => of(g.members, byText(t, locale, g.by, onlyMe)));
    if (step === "health") {
      if (onlyMe) return [t("renewal.leftOf.me")];
      const seen = byActor(going.filter((m) => m.steps.health), (m) => m.steps.health?.by).map((g) => `${namesOf(locale, g.members)}, ${lowerFirst(reviewedText(t, g.by))}`);
      return [[...seen, t(left.length > 1 ? "renewal.leftOf.many" : "renewal.leftOf.one", { list: namesOf(locale, left) })].map((x) => `${x}.`).join(" ")];
    }
    // Nobody has said anything of it yet, whoever it is needed for.
    return !going.some((m) => actorOf(m, step)) ? [t("renewal.undone")] : [t("renewal.left", { list: namesOf(locale, left) })];
  };
  const titleOf = (step: RenewalStepName) =>
    onlyMe && step === "decision" && going[0] ? t("renewal.step.me.continues", { section: going[0].to.name }) : t(STEP_TITLE[step][onlyMe ? 1 : 0]);

  return (
    <main className={u.page}>
      <Zone feather="answered" className={s.indexTop}>
        <CloseLink href="/inicio" onLight />
        <div className={s.bottomText}>
          <p className={b.semibold}>{t("renewal.round", { round: renewal.roundName })}</p>
          <Title as="h1" size={44}>{title}</Title>
          <p className={s.strong}>{t("renewal.until", { date: weekdayDate(locale, renewal.deadline) })}</p>
        </div>
      </Zone>
      <div className={[u.sheet, s.indexSheet].join(" ")}>
        {onlyMe && <p>{t("renewal.goOnMe.help")}</p>}
        <ol className={s.lines}>
          {steps.map((step) => {
            const left = step === "decision" ? people.filter((m) => !m.steps.decision) : going.filter((m) => isLeft(m, step, able));
            const mark: ReactNode = left.length === 0 ? <Tick /> : step === at ? <span aria-hidden="true" className={[u.tick, u.edited].join(" ")}><Icon name="arrowRight" size={18} /></span> : <span aria-hidden="true" className={s.lineIcon}><span className={s.dot} /></span>;
            return <li key={step} className={s.line} aria-current={step === at ? "step" : undefined}>{mark}<LineText title={titleOf(step)} details={details(step, left)} /></li>;
          })}
        </ol>
      </div>
      <div className={f.foot}>
        <ButtonLink href={STEP_PLACE[at]} arrow>{t(GO_ON[at])}</ButtonLink>
        {onlyMe && other && <TextLink href={STEP_PLACE.decision}>{t("renewal.changeOther", { name: other.name })}</TextLink>}
      </div>
    </main>
  );
}

const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase() + text.slice(1);

function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className={[b.link, b.linkCentred].join(" ")}>{children}</Link>;
}
