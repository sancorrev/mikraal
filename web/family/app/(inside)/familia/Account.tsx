"use client";

import { LANGUAGE_NAMES } from "@mikraal/common/i18n/es-ES";
import { HowWeTellRow } from "@/components/inside/HowWeTellRow";
import { useInside } from "@/components/inside/InsideProvider";
import { Row, RowIcon, Section } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { fullName } from "@/lib/people";
import { PRIVACY } from "@/lib/privacy/places";
import u from "@/components/inside/inside.module.css";

/** «Tu cuenta», at the end of 20 whoever is there. */
export function Account() {
  const t = useT();
  const { account } = useInside();
  const name = fullName({ name: account.name ?? "", surnames: account.surnames ?? "" });
  return (
    <Section title={t("family.account")} className={u.tight}>
      <ul className={[u.rows, u.rowsPlain].join(" ")}>
        <li><Row plain href="/familia/mis-datos" lead={<RowIcon low name="person" />} title={t("family.details")} detail={[name, LANGUAGE_NAMES[account.language]].filter(Boolean).join(" · ")} /></li>
        <li><HowWeTellRow /></li>
        <li><Row plain href="/familia/seguridad" lead={<RowIcon low name="lock" />} title={t("family.security")} detail={t("family.securityDetail")} /></li>
        <li><Row plain href={PRIVACY} lead={<RowIcon low name="eye" />} title={t("privacy.title")} detail={t("privacy.detail")} /></li>
        <li><Row plain href="/familia/cerrar-sesion" lead={<RowIcon low name="signOut" />} title={t("family.signOut")} detail={t("family.signOutDetail")} /></li>
      </ul>
    </Section>
  );
}
