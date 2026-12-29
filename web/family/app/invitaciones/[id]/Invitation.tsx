"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { CloseLink } from "@/components/inside/CloseLink";
import { Initial, Title, Zone } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, ButtonLink, Notice } from "@/components/ui";
import { contextsApi } from "@/lib/contexts/client";
import { dayAndMonth } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { shortName } from "@/lib/groups/names";
import { invitationsApi } from "@/lib/invitations/client";
import { refusalOf } from "@/lib/invitations/find";
import { join } from "@/lib/invitations/join";
import { ME } from "@/lib/me/types";
import { fullName, initials } from "@/lib/people";
import { WithInvitation, type WithInvitationProps } from "../WithInvitation";
import u from "@/components/inside/inside.module.css";
import s from "../invitation.module.css";

/** 22 · The invitation of a group: who for, until when, and joining or saying it is not theirs. */
export function Invitation({ id }: { id: string }) {
  return <WithInvitation id={id}>{(props) => <Answer {...props} />}</WithInvitation>;
}

function Answer({ invitation, onRefused }: WithInvitationProps) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const online = useOnline();
  const isHolder = invitation.type === "holder";
  const group = shortName(invitation.groupName);
  const busy = useRef(false);
  /** The last try had no answer: it may have arrived. */
  const unanswered = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const accept = async () => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    try {
      await join(invitationsApi, contextsApi, invitation, unanswered.current);
      // A holder still has to decide who can act on their behalf.
      router.replace(isHolder ? `/familia/${ME}` : "/inicio");
      return;
    } catch (e) {
      const refusal = refusalOf(e);
      if (refusal) return onRefused(refusal);
      unanswered.current = true;
      setError(errorMessage(e));
      setSending(false);
      busy.current = false;
    }
  };
  return (
    <main className={u.page}>
      <Zone feather="invitation" className={s.top}>
        <CloseLink href="/inicio" onLight />
        <div className={[u.toBottom, s.inviter].join(" ")}>
          <p className={s.from}>{t("invitation.invitesYou")}</p>
          <Title as="h1" size={52}>{group}</Title>
        </div>
      </Zone>
      <div className={[u.sheet, s.sheet].join(" ")}>
        <h2 className={s.as}>{t(isHolder ? "invitation.asHolder" : "invitation.asFamilyOf")}</h2>
        <ul className={s.people}>
          {invitation.people.map((p, i) => (
            <li key={p.personId} className={s.person}>
              <Initial main={i === 0}>{initials(p)}</Initial>
              <Title as="span" size={27}>{fullName(p)}</Title>
            </li>
          ))}
        </ul>
        <p className={u.help}>{t("invitation.until", { date: dayAndMonth(locale, invitation.expiresIn) })}</p>
      </div>
      <div className={s.foot}>
        {!online && <Notice>{t("invitation.offline")}</Notice>}
        {online && error && <Notice>{t(error)}</Notice>}
        <Button arrow kind={online ? "primary" : "disabled"} aria-busy={sending} onClick={() => void accept()}>
          {sending ? t("common.busy") : t("invitation.join", { group })}
        </Button>
        <ButtonLink href={`/invitaciones/${invitation.id}/rechazar`} kind="quiet" center>{t(isHolder ? "invitation.notMe" : "invitation.notMine")}</ButtonLink>
      </div>
    </main>
  );
}
