"use client";

import type { MessageKey } from "@mikraal/common/i18n";
import { Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { Button, ButtonLink, Icon } from "@/components/ui";
import { weekdayDate } from "@/lib/dates";
import type { FamilyDocument } from "@/lib/documents/types";
import { isOnlyMe } from "@/lib/renewal/describe";
import { placeOf, toDeliver } from "@/lib/renewal/load";
import { fromRenewal } from "@/lib/renewal/places";
import { continuing } from "@/lib/renewal/steps";
import type { RenewalAnswer } from "@/lib/renewal/types";
import { useOnline } from "@/components/Screen";
import { useRenewal } from "../RenewalProvider";
import { NextButton, StepScreen } from "../StepScreen";
import { useSaving } from "../useSaving";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";
import s from "../renewal.module.css";

function stateOf(d: FamilyDocument): MessageKey {
  if (d.lastRejected) return "renewal.documents.rejected";
  if (d.status === "expired") return "renewal.documents.expired";
  return d.status === "expiring-soon" && d.expiresOn ? "renewal.documents.expires" : "renewal.documents.missing";
}

/** 32 · What has to be delivered, if there is something. It can wait: the renewal is finished without it. */
export function Documents() {
  const t = useT();
  const locale = useLocale();
  const online = useOnline();
  const { renewal, records } = useRenewal();
  const saving = useSaving();
  const people = continuing(renewal.members);
  const onlyMe = isOnlyMe(renewal.members);
  const mine = people.map((m) => ({ m, documents: toDeliver(records[m.member.id]), inReview: (records[m.member.id]?.documents ?? []).filter((d) => d.openRequest) }));
  const left = mine.flatMap(({ m, documents }) => documents.map((d) => ({ m, d })));
  const [first] = left;
  const title =
    left.length > 1 ? t("renewal.documents.many", { count: left.length }) : !first ? t("renewal.documents.none") : t(stateOf(first.d) === "renewal.documents.expires" ? "renewal.documents.expiring" : "renewal.documents.one");
  const fine = mine.filter((x) => x.documents.length === 0 && x.inReview.length === 0);
  const go = (answer: RenewalAnswer) => {
    // Somebody whose step already says it is not asked about again.
    const wanted = mine.map(({ m, documents }) => ({ member: m, answer: { step: "documents", answer: documents.length > 0 ? answer : "reviewed" } as const }));
    void saving.send(wanted.filter((w) => w.member.steps.documents?.answer !== w.answer.answer));
  };
  return (
    <StepScreen
      step="documents"
      saving={saving}
      actions={
        left.length === 0 ? (
          <NextButton saving={saving} label={t("renewal.next")} onClick={() => go("reviewed")} />
        ) : (
          <>
            <Button kind={online ? "quiet" : "disabled"} arrow aria-busy={saving.sending} onClick={() => go("later")}>{t(saving.sending ? "common.busy" : "renewal.documents.later")}</Button>
            <p className={u.help}>{t("renewal.documents.laterHelp")}</p>
          </>
        )
      }
    >
      <Title as="h1" size={44}>{title}</Title>
      {left.map(({ m, d }) => (
        <section key={`${m.member.id}/${d.type.id}`} className={s.card}>
          <p className={[b.line, b.semibold].join(" ")}><Icon name={d.status === "expiring-soon" && !d.lastRejected ? "calendar" : "attention"} /><span>{t(stateOf(d), { date: d.expiresOn ? weekdayDate(locale, d.expiresOn) : "" })}</span></p>
          <div className={b.close}>
            {!onlyMe && <p className={b.name}>{m.member.name}</p>}
            <Title as="h2" size={27}>{d.type.name}</Title>
          </div>
          <ButtonLink href={fromRenewal(`/familia/${placeOf(m)}/documentos/${d.type.id}/entregar`, "documentos")} arrow>{t(d.status === "missing" && !d.lastRejected ? "renewal.documents.send" : "review.sendNew")}</ButtonLink>
        </section>
      ))}
      {mine.flatMap(({ m, inReview }) =>
        inReview.map((d) => (
          <p key={`${m.member.id}/${d.type.id}`} className={b.line}><Icon name="clock" /><span>{t("renewal.documents.inReview", { document: onlyMe ? d.type.name : t("renewal.documentOf", { document: d.type.name, name: m.member.name }) })}</span></p>
        )),
      )}
      {left.length > 0 && fine.map(({ m }) => <p key={m.member.id} className={s.text}>{onlyMe ? t("renewal.documents.fineMe") : t("renewal.documents.fine", { name: m.member.name })}</p>)}
    </StepScreen>
  );
}
