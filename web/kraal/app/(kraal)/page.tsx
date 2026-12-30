"use client";

import { useFrame } from "@/components/frame/FrameContext";
import { KraalPage } from "@/components/frame/KraalPage";
import { Dashboard } from "@/components/home/Dashboard";
import { AllQuiet } from "@/components/states/AllQuiet";
import { LoadingState } from "@/components/states/LoadingState";
import { useTexts } from "@/components/Texts";
import { useLeadTo } from "@/lib/use-lead-to";

/** How the group is, for whoever answers its requests. The rest go to the first destination they have. */
export default function HomePage() {
  const [first] = useFrame().destinations;
  return first?.id === "home" ? <Dashboard /> : <Elsewhere href={first?.href} />;
}

/** Without any destination with a screen, it says the truth. */
function Elsewhere({ href }: { href: string | undefined }) {
  const t = useTexts();
  useLeadTo(href);
  return (
    <KraalPage title={t("home.title")}>
      {href ? <LoadingState /> : <AllQuiet title={t("home.empty.title")} text={t("home.empty.text")} />}
    </KraalPage>
  );
}
