import { t } from "@mikraal/common/i18n";
import { Headline, SquareLink, Subtitle } from "./ui";

/** A plain screen in the app's style that says what will go here and lets the person go back. */
export function Provisional({ message }: { message: string }) {
  return (
    <main
      style={{
        display: "flex", flexDirection: "column", gap: 24,
        padding: "calc(24px + env(safe-area-inset-top)) var(--espacio-margen) 24px",
      }}
    >
      <SquareLink href="/" label={t("common.back")} />
      <Headline>{t("provisional.title")}</Headline>
      <Subtitle>{message}</Subtitle>
    </main>
  );
}
