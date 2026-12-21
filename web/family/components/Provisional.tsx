import { t, type MessageKey } from "@mikraal/common/i18n";
import { getLocale } from "@/lib/locale-server";
import { Headline, SquareLink, Subtitle } from "./ui";

/** A plain screen in the app's style that says what will go here and lets the person go back. */
export async function Provisional({ message, back = "/", children }: { message: MessageKey; back?: string; children?: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <main
      style={{
        display: "flex", flexDirection: "column", gap: 24,
        padding: "calc(24px + env(safe-area-inset-top)) var(--espacio-margen) 24px",
      }}
    >
      <SquareLink href={back} label={t("common.back", locale)} />
      <Headline>{t("provisional.title", locale)}</Headline>
      <Subtitle>{t(message, locale)}</Subtitle>
      {children}
    </main>
  );
}
