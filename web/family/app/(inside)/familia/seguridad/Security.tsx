"use client";

import { Section, Title, WithBar } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { ButtonLink, SquareLink } from "@/components/ui";
import u from "@/components/inside/inside.module.css";
import s from "../family.module.css";

/** 21 · Seguridad. Without changing the password until the backend can start it (S251): no button that does nothing. */
export function Security() {
  const t = useT();
  return (
    <WithBar>
      <div className={[u.margin, s.page, s.apart].join(" ")}>
        <SquareLink href="/familia" label={t("common.back")} />
        <Title as="h1" size={44}>{t("security.title")}</Title>
        <Section title={t("security.sessions")}>
          <p className={s.soft}>{t("security.sessionsHelp")}</p>
          <ButtonLink href="/familia/cerrar-sesion" kind="quiet" trailing="signOut">{t("family.signOut")}</ButtonLink>
        </Section>
      </div>
    </WithBar>
  );
}
