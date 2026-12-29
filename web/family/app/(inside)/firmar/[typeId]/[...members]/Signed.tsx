"use client";

import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { CloseLink } from "@/components/inside/CloseLink";
import { Pairs, Row, Title, Zone } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { Button, ButtonLink, Notice } from "@/components/ui";
import { dateAndTime } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { joinNames } from "@/lib/people";
import { saveCopy } from "@/lib/signatures/save-copy";
import type { FamilySignature, SignableText } from "@/lib/signatures/types";
import u from "@/components/inside/inside.module.css";
import s from "@/components/inside/sign/sign.module.css";

const ANSWER: Record<FamilySignature["answer"], MessageKey> = { yes: "sign.yes", no: "sign.no", signed: "sign.read" };

/** «Firmado»: the answer, who and when; for one child with its copy, for several with a row for each one. */
export function Signed(props: { texts: SignableText[]; left: SignableText[]; onChange?: () => void; onNext: () => void }) {
  const t = useT();
  const locale = useLocale();
  const { texts, left } = props;
  const first = texts[0]!;
  const signature = first.signature!;
  const several = texts.length > 1;
  const names = (of: readonly SignableText[]) => joinNames(locale, of.map((x) => x.member.name));
  const title = useRef<HTMLElement>(null);
  // It takes the place of the text: its title is read out and the keyboard starts there.
  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus();
  }, []);

  return (
    <main className={u.page}>
      <Zone feather="signed" className={[s.signedTop, several ? s.signedSeveral : ""].join(" ")}>
        <CloseLink href="/inicio" onLight />
        <div className={s.signedText}>
          <p className={s.who}>{t("sign.heading", { names: names(texts), round: signature.roundName })}</p>
          <Title as="h1" size={52} ref={title} focusable>{t("sign.signed")}</Title>
          <p className={s.strong}>{left.length > 0 ? t("sign.left", { document: first.name, names: names(left) }) : t("sign.nothingElse", { document: first.name })}</p>
        </div>
      </Zone>
      <div className={[u.sheet, s.sheet].join(" ")}>
        {several ? (
          <ul className={u.rows}>
            {texts.map((x) => (
              <li key={x.member.personId}>
                <Row plain href={`/firmar/${x.documentTypeId}/${x.member.personId}`} title={<Answer who={x.member.name} answer={x.signature!.answer} />} />
              </li>
            ))}
          </ul>
        ) : (
          <Answer who={t(signature.signedByMe ? "sign.yourAnswer" : "sign.answer")} answer={signature.answer} />
        )}
        <Pairs
          pairs={[
            [t("sign.signature"), signature.signedBy],
            [t("sign.date"), dateAndTime(locale, signature.signedAt)],
          ]}
        />
        {several && <p className={u.help}>{t(first.answerKind === "yes-no" ? "sign.openEach" : "sign.openEachCopy")}</p>}
      </div>
      <div className={s.foot}>
        {left.length > 0 && <Button onClick={props.onNext} trailing="pencil">{t("sign.signFor", { names: names(left) })}</Button>}
        {several ? (
          <ButtonLink href="/inicio" kind={left.length > 0 ? "quiet" : "primary"} center>{t("sign.goHome")}</ButtonLink>
        ) : (
          <>
            {props.onChange && <Button kind="quiet" onClick={props.onChange}>{t("sign.changeAnswer")}</Button>}
            <Copy signatureId={signature.id} />
          </>
        )}
      </div>
    </main>
  );
}

function Answer({ who, answer }: { who: string; answer: FamilySignature["answer"] }) {
  const t = useT();
  return (
    <span className={s.given}>
      <span className={u.help}>{who}</span>
      <Title as="span" size={34}>{t(ANSWER[answer])}</Title>
    </span>
  );
}

/** The PDF goes from the server to where the person keeps it: the app does not. */
function Copy({ signatureId }: { signatureId: string }) {
  const t = useT();
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const save = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await saveCopy(signatureId, t("sign.copyName"));
    } catch (e) {
      setError(errorMessage(e));
    }
    setSaving(false);
    busy.current = false;
  };
  return (
    <>
      {error && <Notice>{t(error)}</Notice>}
      <Button kind="quiet" icon="download" aria-busy={saving} onClick={() => void save()}>{saving ? t("common.busy") : t("sign.download")}</Button>
    </>
  );
}
