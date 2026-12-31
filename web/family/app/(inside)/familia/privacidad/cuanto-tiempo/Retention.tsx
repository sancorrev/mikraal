"use client";

import { Title } from "@/components/inside/pieces";
import { PrivacyPage, Waiting } from "@/components/inside/privacy/pieces";
import { Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { privacyApi } from "@/lib/privacy/client";
import { kept } from "@/lib/privacy/describe";
import s from "@/components/inside/privacy/privacy.module.css";

/** 45 · How long, as the big thing, and whether asking changes it. The server says it. */
export function Retention() {
  const t = useT();
  const locale = useLocale();
  const loaded = useLoaded("privacy", privacyApi.view);
  const { data } = loaded;
  return (
    <PrivacyPage title={t("privacy.retention")} intro={t("retention.intro")} busy={loaded.loading}>
      {!data ? <Waiting loaded={loaded} titled /> : (
        <>
          <Staleness at={loaded.at} error={loaded.error} />
          <ul className={s.kept}>
            {kept(t, locale, data.retention).map(({ key, time, unit, what, why }) => (
              <li key={key}>
                <p className={s.time}><Title as="span" size={52}>{time}</Title><span className={s.unit}>{unit}</span></p>
                <p className={s.what}><b>{what}</b><span className={s.small}>{why}</span></p>
              </li>
            ))}
          </ul>
          {data.draft && <p className={s.small}>{t("retention.draft")}</p>}
        </>
      )}
    </PrivacyPage>
  );
}
