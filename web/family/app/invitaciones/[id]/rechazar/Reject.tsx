"use client";

import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { CloseLink } from "@/components/inside/CloseLink";
import { FootFeather, Title, Zone } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, ButtonLink, Icon, Notice } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { shortName } from "@/lib/groups/names";
import { invitationsApi } from "@/lib/invitations/client";
import { refusalOf } from "@/lib/invitations/find";
import { WithInvitation, type WithInvitationProps } from "../../WithInvitation";
import u from "@/components/inside/inside.module.css";
import c from "@/app/(inside)/familia/family.module.css";
import s from "../../invitation.module.css";

/** 22 · «No son mis hijos» asks first, and then thanks. */
export function Reject({ id }: { id: string }) {
  return <WithInvitation id={id}>{(props) => <Ask {...props} />}</WithInvitation>;
}

function Ask({ invitation, onRefused }: WithInvitationProps) {
  const t = useT();
  const online = useOnline();
  const isHolder = invitation.type === "holder";
  const group = shortName(invitation.groupName);
  const back = `/invitaciones/${invitation.id}`;
  const busy = useRef(false);
  /** The last try had no answer: it may have arrived. */
  const unanswered = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const [told, setTold] = useState(false);
  const reject = async () => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    try {
      await invitationsApi.reject(invitation.id);
      setTold(true);
    } catch (e) {
      const refusal = refusalOf(e);
      if (refusal === "used" && unanswered.current) return setTold(true);
      if (refusal) return onRefused(refusal);
      unanswered.current = true;
      setError(errorMessage(e));
      setSending(false);
      busy.current = false;
    }
  };
  if (told) return <Thanks group={group} />;
  return (
    <Screen
      gap={28}
      offlineMessage="invitation.offline"
      decoration={<FootFeather />}
      header={<CloseLink href={back} back />}
      actions={
        <>
          {online && error && <Notice>{t(error)}</Notice>}
          <Button arrow kind={online ? "primary" : "disabled"} aria-busy={sending} onClick={() => void reject()}>{sending ? t("common.busy") : t("invitation.tell")}</Button>
          <ButtonLink href={back} kind="quiet">{t("invitation.backToIt")}</ButtonLink>
        </>
      }
    >
      <Title as="h1" size={44}>{t(isHolder ? "invitation.notMeTitle" : "invitation.notMineTitle")}</Title>
      <ul className={c.consequences}>
        <li className={c.consequence}><Icon name="check" /><span>{t("invitation.weTell", { group })}</span></li>
        <li className={c.consequence}><Icon name="close" /><span>{t("invitation.notJoined")}</span></li>
        <li className={c.consequence}><Icon name="close" /><span>{t("invitation.stops")}</span></li>
      </ul>
    </Screen>
  );
}

function Thanks({ group }: { group: string }) {
  const t = useT();
  const title = useRef<HTMLElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus();
  }, []);
  return (
    <main className={u.page}>
      <Zone closed feather="thanks" className={s.thanks}>
        <div className={[u.toBottom, s.thanksText].join(" ")}>
          <Title as="h1" size={52} ref={title} focusable>{t("invitation.thanks")}</Title>
          <p>{t("invitation.thanksHelp", { group })}</p>
        </div>
      </Zone>
      <div className={[s.foot, s.pushed].join(" ")}><ButtonLink href="/inicio" center>{t("invitation.goHome")}</ButtonLink></div>
    </main>
  );
}
