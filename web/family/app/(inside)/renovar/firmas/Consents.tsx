"use client";

import { useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { RowButton, Tick, Title } from "@/components/inside/pieces";
import { ReadAndSign, type NotSigned, type ReadableText } from "@/components/inside/sign/ReadAndSign";
import { useLocale, useT } from "@/components/Locale";
import { consentText, namesOf } from "@/lib/renewal/describe";
import type { ToSave } from "@/lib/renewal/save";
import { consentOf, continuing, textsOf, type ToSign } from "@/lib/renewal/steps";
import type { NewSignature } from "@/lib/signatures/types";
import { useRenewal } from "../RenewalProvider";
import { NextButton, StepScreen, StepTop } from "../StepScreen";
import { Overtaken } from "../Overtaken";
import { useSaving } from "../useSaving";
import u from "@/components/inside/inside.module.css";
import s from "../renewal.module.css";

const keyOf = ({ consent }: ToSign) => `${consent.versionId}/${consent.wording}`;

/**
 * 32 · The texts of the new round, one by one, with the screen of 25. An answer of the round before never counts and is
 * never shown: nothing comes marked. Once they are all answered, who said what, to change it.
 */
export function Consents() {
  const t = useT();
  const locale = useLocale();
  const { renewal, again } = useRenewal();
  const saving = useSaving();
  const [skipped, setSkipped] = useState<readonly string[]>([]);
  /** The text whose answer is being changed. */
  const [changing, setChanging] = useState<string>();
  const [notice, setNotice] = useState<MessageKey>();
  const people = continuing(renewal.members);
  const all = textsOf(people);
  const unanswered = (x: ToSign) => x.members.filter((m) => m.canSign && !consentOf(m, x)?.answer);
  const toChange = all.find((x) => keyOf(x) === changing);
  const current = toChange ?? all.find((x) => !skipped.includes(keyOf(x)) && unanswered(x).length > 0);

  if (saving.overtaken.length > 0) return <Overtaken step="consents" saving={saving} />;
  if (!current) {
    const signed = all.filter((x) => x.members.some((m) => consentOf(m, x)?.answer));
    const canChange = (x: ToSign) => x.consent.answerKind === "yes-no" && x.members.some((m) => m.canSign);
    return (
      <StepScreen step="consents" saving={saving} actions={<NextButton saving={saving} label={t("renewal.next")} onClick={() => void saving.send([])} />}>
        <Title as="h1" size={44}>{t(people.every((m) => m.canSign) ? "renewal.consents" : "renewal.consents.waiting")}</Title>
        {signed.length > 0 && (
          <ul className={s.rows}>
            {signed.map((x) => {
              const detail = x.members.flatMap((m) => {
                const answer = consentOf(m, x)?.answer;
                return answer ? [t("renewal.consents.answer", { names: namesOf(locale, [m]), answer: consentText(t, answer) })] : [];
              }).join(" · ");
              return (
                <li key={keyOf(x)}>
                  {canChange(x) ? (
                    <RowButton lead={<Tick />} title={x.consent.name} detail={detail} onClick={() => setChanging(keyOf(x))} />
                  ) : (
                    <div className={[s.line, s.given].join(" ")}><Tick /><span className={s.lineText}><span className={u.rowTitle}>{x.consent.name}</span><span className={u.rowDetail}>{detail}</span></span></div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {signed.some(canChange) && <p className={u.help}>{t("renewal.consents.change")}</p>}
      </StepScreen>
    );
  }

  const members = toChange ? toChange.members.filter((m) => m.canSign) : unanswered(current);
  const { consent } = current;
  const isLast = !toChange && !all.some((x) => x !== current && !skipped.includes(keyOf(x)) && unanswered(x).length > 0);
  const text = renewal.texts.find((x) => x.versionId === consent.versionId && x.wording === consent.wording);
  const shown: ReadableText[] = members.map((m) => ({
    name: consent.name,
    answerKind: consent.answerKind,
    versionId: consent.versionId,
    wording: consent.wording,
    language: text?.language ?? "",
    text: text?.text ?? "",
    sha256: text?.sha256 ?? "",
    member: { personId: m.member.id, name: m.member.name, surnames: m.member.surnames },
    canSign: m.canSign,
    whoCanSign: m.whoCanSign,
  }));

  const sign = async (items: NewSignature[]): Promise<NotSigned | undefined> => {
    let notSigned: NotSigned | undefined = { again: false };
    const wanted = items.map(({ id, memberId, answer }): ToSave => {
      const { versionId, language, wording, sha256 } = shown[0]!;
      return { member: members.find((m) => m.member.id === memberId)!, answer: { step: "consents", signatures: [{ id, versionId, language, wording, sha256, ...(answer ? { answer } : {}) }] } };
    });
    await saving.send(wanted, (newer) => {
      notSigned = undefined;
      if (isLast && items.length === members.length) return saving.onTo(newer);
      setChanging(undefined);
      setNotice(undefined);
      window.scrollTo(0, 0);
    }, () => {
      // Another version: the renewal brings its text, and nothing of the old one was signed.
      setNotice("sign.changed");
      again();
    });
    return notSigned;
  };
  const position = all.findIndex((x) => keyOf(x) === keyOf(current)) + 1;
  return (
    <ReadAndSign
      // Another text, or somebody less to sign it for, starts from nothing: no answer is carried over.
      key={`${keyOf(current)}/${members.map((m) => m.member.id).join()}`}
      header={<StepTop step="consents" over={t("renewal.textOf", { round: renewal.roundName, n: position, total: all.length })} />}
      texts={shown}
      notice={notice}
      problem={saving.problem}
      onSign={sign}
      onSkip={consent.mandatory || toChange ? undefined : () => (isLast ? saving.onTo([]) : setSkipped((k) => [...k, keyOf(current)]))}
    />
  );
}
