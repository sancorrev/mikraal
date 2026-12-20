import { t } from "@mikraal/common/i18n";
import { Mosaic } from "@/components/Mosaic";
import { MosaicButton } from "@/components/MosaicButton";
import { ButtonLink, Headline } from "@/components/ui";
import s from "./welcome.module.css";

export default function Welcome() {
  return (
    <main className={s.welcome}>
      <div className={s.mosaicArea}>
        <div className={s.mosaicRows}>
          <MosaicButton pauseLabel={t("mosaic.pause")} resumeLabel={t("mosaic.resume")}>
            <Mosaic />
          </MosaicButton>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-horizontal-morado.svg" alt={t("app.name")} className={s.logo} width={142} height={30} />
      </div>
      <div className={s.footer}>
        <Headline className={s.title}>{t("welcome.title")}</Headline>
        <div>
          <ButtonLink href="/crear-cuenta" block>{t("welcome.createAccount")}</ButtonLink>
          <ButtonLink href="/entrar" kind="text">{t("welcome.haveAccount")}</ButtonLink>
        </div>
      </div>
    </main>
  );
}
