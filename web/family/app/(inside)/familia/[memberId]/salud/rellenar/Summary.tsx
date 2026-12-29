"use client";

import type { ReactNode } from "react";
import { LANGUAGE_NAMES } from "@mikraal/common/i18n/es-ES";
import { Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, Notice } from "@/components/ui";
import type { HealthDeclaration } from "@/lib/health/types";
import { paragraphs } from "@/lib/signatures/same-text";
import { WhatIsSent, type Sending } from "./WhatIsSent";
import u from "@/components/inside/inside.module.css";
import s from "@/components/inside/blocks.module.css";

/** 28 · What is going to be sent, and the signature after its text: never fixed at the bottom. */
export function Summary(props: Sending & { header: ReactNode; notices: readonly string[]; declaration: HealthDeclaration; nothing: boolean; sending: boolean; onSend: () => void }) {
  const t = useT();
  const locale = useLocale();
  const online = useOnline();
  const { header, notices, declaration, nothing, sending, onSend, ...sent } = props;
  return (
    <main className={u.page}>
      <div className={[u.margin, u.screen].join(" ")}>
        <div className={u.screenTop}>{header}</div>
        <Title as="h1" size={44} focusable>{t(sent.approved ? "health.thisChanges" : "health.thisIsSent")}</Title>
        {notices.length > 0 && <div className={s.close}>{notices.map((n) => <Notice key={n}>{n}</Notice>)}</div>}
        {nothing ? <p className={s.plain}>{t("health.nothingChanged")}</p> : <WhatIsSent {...sent} />}
        {!nothing && (
          <section className={s.section}>
            <Title as="h2" size={27}>{t("health.yourSignature")}</Title>
            {declaration.language !== locale && declaration.language in LANGUAGE_NAMES && (
              <p className={u.help}>{t("sign.language", { language: LANGUAGE_NAMES[declaration.language as keyof typeof LANGUAGE_NAMES] })}</p>
            )}
            <div className={s.reading} lang={declaration.language}>{paragraphs(declaration.text).map((p, i) => <p key={i}>{p}</p>)}</div>
          </section>
        )}
      </div>
      {!nothing && (
        <div className={s.afterText}>
          {!online && <Notice>{t("health.offline")}</Notice>}
          <Button kind={online ? "primary" : "disabled"} trailing="pencil" aria-busy={sending} onClick={onSend}>{sending ? t("common.busy") : t("health.signAndSend")}</Button>
        </div>
      )}
    </main>
  );
}
