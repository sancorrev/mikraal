"use client";

import type { MessageKey } from "@mikraal/common/i18n";
import { LanguageNotice, Reading } from "@/components/inside/activities/pieces";
import { Title } from "@/components/inside/pieces";
import { PrivacyForm, Waiting } from "@/components/inside/privacy/pieces";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { legalText } from "@/lib/privacy/client";
import type { LegalDocument } from "@/lib/privacy/types";

/** 45 · One of the legal texts, inside the app or before having an account: it needs no session. */
export function LegalReading({ which, back }: { which: LegalDocument; back: { href: string; label?: MessageKey; name: string } }) {
  const t = useT();
  const locale = useLocale();
  const loaded = useLoaded(`${which}/${locale}`, () => legalText(which, locale));
  const { data } = loaded;
  return (
    <PrivacyForm back={{ arrow: true, ...back }} busy={loaded.loading}>
      {!data ? <Waiting loaded={loaded} messages={{ "not-found": "legal.gone" }} /> : (
        <>
          <Title as="h1" size={44}>{data.title}</Title>
          <LanguageNotice language={data.language} />
          <Reading text={data.paragraphs.join("\n\n")} language={data.language} />
        </>
      )}
    </PrivacyForm>
  );
}
