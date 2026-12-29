"use client";

import { useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { CloseLink } from "@/components/inside/CloseLink";
import { ReadAndSign, type NotSigned } from "@/components/inside/sign/ReadAndSign";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { joinNames } from "@/lib/people";
import { signaturesApi } from "@/lib/signatures/client";
import { groupByText } from "@/lib/signatures/same-text";
import type { FamilySignature, NewSignature, SignableText } from "@/lib/signatures/types";
import { Signed } from "./Signed";
import u from "@/components/inside/inside.module.css";
import s from "@/components/inside/sign/sign.module.css";

/** What was on screen no longer counts: the group published another text, or changed who can sign. */
const STALE: Partial<Record<string, MessageKey>> = {
  "text-version-outdated": "sign.changed",
  "text-mismatch": "sign.changed",
  "missing-right": "sign.rightLost",
};

/**
 * 19 and 25 · Reading and signing, for one or several children, and «Firmado». The server says who can sign, what is
 * already signed and the exact text; here it is only shown and answered.
 */
export function Sign({ typeId, members }: { typeId: string; members: string[] }) {
  const t = useT();
  const locale = useLocale();
  const loaded = useLoaded(`${typeId}/${members.join("/")}/${locale}`, () => Promise.all(members.map((m) => signaturesApi.text(typeId, m, locale))));
  /** Those signed just now, to show only theirs. */
  const [justSigned, setJustSigned] = useState<string[]>([]);
  /** The member whose answer is being changed. */
  const [changing, setChanging] = useState(false);
  /** Why the text had to be asked for again, over the new one. */
  const [notice, setNotice] = useState<MessageKey>();
  const { data: texts } = loaded;

  if (!texts) {
    return (
      <main className={u.page}>
        <div className={u.closeOnly}><CloseLink href="/inicio" /></div>
        {loaded.error === undefined || loaded.loading ? (
          <Loading like="text" />
        ) : (
          <LoadFailed error={loaded.error} retry={loaded.reload} messages={{ "not-found": "sign.notFound", "missing-right": "sign.notFound" }} />
        )}
      </main>
    );
  }

  const idOf = (x: SignableText) => x.member.personId;
  const pending = texts.filter((x) => !x.signature);
  const toSign = groupByText(pending.filter((x) => x.canSign));
  const signed = texts.filter((x) => x.signature && (justSigned.length === 0 || justSigned.includes(idOf(x))));
  const done = (signatures: FamilySignature[]) => {
    loaded.replace(texts.map((x) => ({ ...x, signature: signatures.find((y) => y.memberId === idOf(x)) ?? x.signature })));
    setJustSigned(signatures.map((x) => x.memberId));
    setChanging(false);
    setNotice(undefined);
  };
  const askAgain = async (why: MessageKey) => {
    loaded.replace(await Promise.all(members.map((m) => signaturesApi.text(typeId, m, locale))));
    setNotice(why);
    window.scrollTo(0, 0);
  };

  const sign = async (items: NewSignature[]): Promise<NotSigned | undefined> => {
    try {
      done(await signaturesApi.sign(group[0]!, items));
      return undefined;
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      const stale = STALE[code];
      if (!stale) return { again: false, why: code === "answer-decided-by-holder" ? "sign.decidedByHolder" : errorMessage(e) };
      return askAgain(stale).then(() => ({ again: true }), (failure: unknown) => ({ again: true, why: errorMessage(failure) }));
    }
  };

  // Signed now, or nothing left that this person can sign and something to show.
  const showSigned = !changing && signed.length > 0 && (justSigned.length > 0 || pending.length === 0);
  if (showSigned) {
    return (
      <Signed
        texts={signed}
        left={justSigned.length > 0 ? toSign.flat() : []}
        onChange={signed.length === 1 && signed[0]!.canSign && signed[0]!.answerKind === "yes-no" ? () => setChanging(true) : undefined}
        onNext={() => setJustSigned([])}
      />
    );
  }
  const group = changing ? signed : (toSign[0] ?? pending.slice(0, 1));
  return (
    <ReadAndSign
      // Another text starts from nothing: no answer is carried over.
      key={group.map((x) => `${idOf(x)}/${x.sha256}`).join()}
      header={
        <>
          <CloseLink href="/inicio" />
          <p className={s.who}>{t("sign.heading", { names: joinNames(locale, group.map((x) => x.member.name)), round: group[0]!.roundName })}</p>
        </>
      }
      texts={group}
      notice={notice}
      onSign={sign}
    />
  );
}
