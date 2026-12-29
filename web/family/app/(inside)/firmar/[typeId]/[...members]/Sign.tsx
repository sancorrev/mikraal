"use client";

import { useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { CloseLink } from "@/components/inside/CloseLink";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale } from "@/components/Locale";
import { signaturesApi } from "@/lib/signatures/client";
import { groupByText } from "@/lib/signatures/same-text";
import type { FamilySignature, SignableText } from "@/lib/signatures/types";
import { ReadAndSign } from "./ReadAndSign";
import { Signed } from "./Signed";
import u from "@/components/inside/inside.module.css";
import s from "./sign.module.css";

/**
 * 19 and 25 · Reading and signing, for one or several children, and «Firmado». The server says who can sign, what is
 * already signed and the exact text; here it is only shown and answered.
 */
export function Sign({ typeId, members }: { typeId: string; members: string[] }) {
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

  const idOf = (t: SignableText) => t.member.personId;
  const pending = texts.filter((t) => !t.signature);
  const toSign = groupByText(pending.filter((t) => t.canSign));
  const signed = texts.filter((t) => t.signature && (justSigned.length === 0 || justSigned.includes(idOf(t))));
  const done = (signatures: FamilySignature[]) => {
    loaded.replace(texts.map((t) => ({ ...t, signature: signatures.find((x) => x.memberId === idOf(t)) ?? t.signature })));
    setJustSigned(signatures.map((x) => x.memberId));
    setChanging(false);
    setNotice(undefined);
  };
  const askAgain = async (why: MessageKey) => {
    loaded.replace(await Promise.all(members.map((m) => signaturesApi.text(typeId, m, locale))));
    setNotice(why);
    window.scrollTo(0, 0);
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
      key={group.map((t) => `${idOf(t)}/${t.sha256}`).join()}
      texts={group}
      notice={notice}
      askAgain={askAgain}
      onSigned={done}
    />
  );
}
