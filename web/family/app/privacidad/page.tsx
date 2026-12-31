import { t } from "@mikraal/common/i18n";
import { LegalReading } from "@/components/LegalReading";
import { getLocale } from "@/lib/locale-server";

/** The same text of 45, for whoever has no account yet. */
export default async function Page() {
  return <LegalReading which="privacy" back={{ href: "/crear-cuenta/tus-datos", label: "common.back", name: t("app.name", await getLocale()) }} />;
}
