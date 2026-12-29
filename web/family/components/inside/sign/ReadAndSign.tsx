"use client";

import { useRef, useState, type ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { LANGUAGE_NAMES } from "@mikraal/common/i18n/es-ES";
import { AnswerPair } from "@/components/inside/AnswerPair";
import { Title } from "@/components/inside/pieces";
import { Checkbox } from "@/components/controls";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, Notice } from "@/components/ui";
import { joinNames } from "@/lib/people";
import { SignatureIds, type Choice } from "@/lib/signatures/attempt";
import { paragraphs } from "@/lib/signatures/same-text";
import type { NewSignature, SignableText } from "@/lib/signatures/types";
import u from "@/components/inside/inside.module.css";
import s from "./sign.module.css";

/** What is shown of a text and of whom it is for: the same for a signature on its own (19 and 25) and in the renewal (32). */
export type ReadableText = Pick<SignableText, "name" | "answerKind" | "versionId" | "language" | "wording" | "text" | "sha256" | "member" | "canSign" | "whoCanSign">;

/** Why nothing was signed. `again`: the text or the right changed, so what was chosen no longer counts. */
export type NotSigned = { again: boolean; why?: MessageKey };

/**
 * The text and what is answered to it. Everybody in `texts` has the same text. Nothing comes chosen, the answers look the
 * same, and signing takes two presses: choosing and «Firmar», which comes after the text and is not fixed below.
 */
export function ReadAndSign(props: {
  /** The top of the screen: how to leave it and whose text it is. */
  header: ReactNode;
  texts: ReadableText[];
  /** What the person has to know before reading it. */
  notice?: MessageKey;
  /** What went wrong the last time, said by whoever sends it. */
  problem?: string;
  /** Nothing comes back once signed: whoever opened it shows what follows. */
  onSign: (items: NewSignature[]) => Promise<NotSigned | undefined>;
  /** For a text that may be left without an answer. */
  onSkip?: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const online = useOnline();
  const { texts } = props;
  const first = texts[0]!;
  const several = texts.length > 1;
  const isConsent = first.answerKind === "yes-no";
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [error, setError] = useState<MessageKey>();
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const ids = useRef(new SignatureIds());
  const names = (of: readonly ReadableText[]) => joinNames(locale, of.map((x) => x.member.name));
  const answers = [{ value: "yes", label: t("sign.yes") }, { value: "no", label: t("sign.no") }] as const;
  const chosen = texts.filter((x) => choices[x.member.personId]);

  const choose = (memberId: string, choice: Choice | undefined) => {
    if (busy.current) return;
    setError(undefined);
    setChoices(({ [memberId]: _, ...others }) => (choice ? { ...others, [memberId]: choice } : others));
  };

  const sign = async () => {
    if (busy.current || chosen.length === 0) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    const problem = await props.onSign(ids.current.items(texts, choices));
    if (!problem) return ids.current.clear();
    // It is another text, or another right: it has to be read and answered again.
    if (problem.again) setChoices({});
    setError(problem.why);
    setSending(false);
    busy.current = false;
  };

  const label = !several
    ? t("sign.sign")
    : t(chosen.length < texts.length && chosen.length === 1 ? "sign.signOnlyFor" : "sign.signFor", { names: names(chosen) });
  return (
    <main className={u.page}>
      <div className={s.reading}>
        <div className={s.top}>{props.header}</div>
        {props.notice && <Notice>{t(props.notice)}</Notice>}
        <Title as="h1" size={44}>{first.name}</Title>
        {first.language !== locale && first.language in LANGUAGE_NAMES && (
          <p className={u.help}>{t("sign.language", { language: LANGUAGE_NAMES[first.language as keyof typeof LANGUAGE_NAMES] })}</p>
        )}
        <div className={s.text} lang={first.language}>{paragraphs(first.text).map((p, i) => <p key={i}>{p}</p>)}</div>
        {!first.canSign ? (
          <NotAllowed text={first} />
        ) : isConsent ? (
          several ? (
            <div className={s.children}>
              {texts.map(({ member }) => (
                <section key={member.personId} className={s.child}>
                  <Title as="h2" size={27}>{member.name}</Title>
                  <AnswerPair label={t("sign.answerFor", { name: member.name })} options={answers} value={choices[member.personId]} onChange={(v) => choose(member.personId, v)} />
                </section>
              ))}
            </div>
          ) : (
            <AnswerPair label={t("sign.yourAnswer")} options={answers} value={choices[first.member.personId]} onChange={(v) => choose(first.member.personId, v)} />
          )
        ) : (
          <section className={s.marks}>
            <Title as="h2" size={27}>{t("sign.forWhom")}</Title>
            {texts.map(({ member }) => (
              <div key={member.personId} className={s.mark}>
                <Checkbox label={member.name} checked={Boolean(choices[member.personId])} onChange={(v) => choose(member.personId, v ? "read" : undefined)} />
              </div>
            ))}
          </section>
        )}
      </div>
      {first.canSign && (
        <div className={s.action}>
          {!online && <Notice>{t("sign.offline")}</Notice>}
          {(error || props.problem) && <Notice>{error ? t(error) : props.problem}</Notice>}
          {chosen.length === 0 ? (
            <Button kind="disabled">{t(isConsent ? "sign.choose" : "sign.markWhom")}</Button>
          ) : (
            <Button kind={online ? "primary" : "disabled"} trailing="pencil" aria-busy={sending} onClick={() => void sign()}>{sending ? t("common.busy") : label}</Button>
          )}
          {props.onSkip && <Button kind="quiet" onClick={props.onSkip}>{t("sign.leave")}</Button>}
        </div>
      )}
    </main>
  );
}

/** The text is served to them too, with who can sign it. Never why they cannot. */
function NotAllowed({ text }: { text: ReadableText }) {
  const t = useT();
  const locale = useLocale();
  const { whoCanSign } = text;
  const [before, after] = t(whoCanSign.length > 1 ? "sign.whoCanMany" : "sign.whoCan").split("{names}");
  return (
    <section className={[u.lilaCard, s.notAllowed].join(" ")}>
      <Title as="h2" size={27}>{t("sign.notAllowed", { name: text.member.name })}</Title>
      <p>
        {whoCanSign.length > 0 && <>{before}<strong className={s.names}>{joinNames(locale, whoCanSign)}</strong>{after} </>}
        {t("sign.whoDecides")}
      </p>
    </section>
  );
}
