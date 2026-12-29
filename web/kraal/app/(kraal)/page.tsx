"use client";

import { useFrame } from "@/components/frame/FrameContext";
import { KraalPage } from "@/components/frame/KraalPage";
import { AllQuiet } from "@/components/states/AllQuiet";
import { LoadingState } from "@/components/states/LoadingState";
import { useTexts } from "@/components/Texts";
import { useLeadTo } from "@/lib/use-lead-to";

/** It leads to the first destination of whoever works here. Without any with a screen, it says the truth. */
export default function HomePage() {
  const t = useTexts();
  const [first] = useFrame().destinations;
  useLeadTo(first?.href);
  return (
    <KraalPage title={t("home.title")}>
      {first ? (
        <LoadingState />
      ) : (
        <AllQuiet title={t("home.empty.title")} text={t("home.empty.text")} />
      )}
    </KraalPage>
  );
}
