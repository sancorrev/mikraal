import { notFound } from "next/navigation";
import { t } from "@mikraal/common/i18n";
import { LegalReading } from "@/components/LegalReading";
import { getLocale } from "@/lib/locale-server";
import { legalOf, PRIVACY } from "@/lib/privacy/places";

export default async function Page({ params }: { params: Promise<{ document: string }> }) {
  const which = legalOf((await params).document);
  if (!which) notFound();
  return <LegalReading which={which} back={{ href: PRIVACY, label: "privacy.back", name: t("privacy.title", await getLocale()) }} />;
}
