"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CloseLink } from "@/components/inside/CloseLink";
import { FootFeather, Highlighted, Title } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { ButtonLink } from "@/components/ui";
import { REFUSAL_TEXT, type Refusal } from "@/lib/invitations/find";
import u from "@/components/inside/inside.module.css";
import s from "./invitation.module.css";

/** 22 · An invitation that cannot be answered, or none. Never whose it is, nor which email it was sent to. */
export function Closed({ refusal, email, actions }: { refusal: Refusal; email: string; actions?: ReactNode }) {
  const t = useT();
  const { title, help } = REFUSAL_TEXT[refusal];
  const heading = useRef<HTMLElement>(null);
  // It takes the place of what was there: its title is read out and the keyboard starts there.
  useEffect(() => heading.current?.focus(), []);
  return (
    <Screen
      offlineMessage="errors.offline"
      decoration={<FootFeather />}
      header={<CloseLink href="/inicio" />}
      actions={actions ?? <ButtonLink href="/inicio" center>{t("invitation.goHome")}</ButtonLink>}
    >
      <div className={s.said}>
        <Title as="h1" size={44} ref={heading} focusable>{t(title)}</Title>
        <p className={u.help17}><Highlighted text={t(help)} placeholder="{email}" value={email} /></p>
      </div>
    </Screen>
  );
}
