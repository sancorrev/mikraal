import { t } from "@mikraal/common/i18n";
import { Mosaic } from "@/components/Mosaic";
import { MosaicButton } from "@/components/MosaicButton";
import { WelcomeButtons } from "@/components/ProviderEntry";
import { Resume } from "@/components/Resume";
import { FAKE_DATA } from "@/lib/config";
import { getLocale } from "@/lib/locale-server";
import { ButtonLink, Headline } from "@/components/ui";
import s from "./welcome.module.css";

export default async function Welcome() {
  const locale = await getLocale();
  return (
    <main className={s.welcome}>
      <div className={s.mosaicArea}>
        <div className={s.mosaicRows}>
          <MosaicButton pauseLabel={t("mosaic.pause", locale)} resumeLabel={t("mosaic.resume", locale)}>
            <Mosaic />
          </MosaicButton>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-horizontal-morado.svg" alt={t("app.name", locale)} className={s.logo} width={142} height={30} />
      </div>
      <Resume />
      <div className={s.footer}>
        <Headline className={s.title}>{t("welcome.title", locale)}</Headline>
        <div>
          {FAKE_DATA ? (
            <>
              <ButtonLink href="/crear-cuenta" block>{t("welcome.createAccount", locale)}</ButtonLink>
              <ButtonLink href="/entrar" kind="text">{t("welcome.haveAccount", locale)}</ButtonLink>
            </>
          ) : (
            <WelcomeButtons />
          )}
        </div>
      </div>
    </main>
  );
}
