import { t } from "@mikraal/common/i18n";
import { Title } from "@/components/inside/pieces";
import { Screen } from "@/components/Screen";
import { ButtonLink, Mark } from "@/components/ui";
import { getLocale } from "@/lib/locale-server";
import u from "@/components/inside/inside.module.css";

/** 48 · Without a session: nothing here knows who it was. */
export default async function Page() {
  const locale = await getLocale();
  return (
    <Screen foot header={<Mark onLight className={u.markIcon} />} actions={<ButtonLink href="/" kind="quiet" center>{t("deleted.home", locale)}</ButtonLink>}>
      <Title as="h1" size={52}>{t("deleted.title", locale)}</Title>
      <p>{t("deleted.closed", locale)}</p>
      <p>{t("deleted.group", locale)}</p>
    </Screen>
  );
}
