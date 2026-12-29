"use client";

import { useFrame } from "@/components/frame/FrameContext";
import { KraalPage } from "@/components/frame/KraalPage";
import { NothingWaiting } from "@/components/requests/NothingWaiting";
import { LoadingState } from "@/components/states/LoadingState";
import { ProblemState } from "@/components/states/ProblemState";
import { useTexts } from "@/components/Texts";
import { openAreas } from "@/lib/requests/areas";
import { useLeadTo } from "@/lib/use-lead-to";

/** It leads to the first part this person decides that has something waiting, or to the first one. */
export default function RequestsStartPage() {
  const t = useTexts();
  const { summary, refreshSummary } = useFrame();
  const areas = summary.status === "ready" ? openAreas(summary.data) : [];
  const href = (areas.find(({ count = 0 }) => count > 0) ?? areas[0])?.href;
  useLeadTo(href);
  return (
    <KraalPage title={t("nav.applications")}>
      {summary.status === "failed" ? (
        <ProblemState problem={summary.problem} onRetry={refreshSummary} />
      ) : summary.status === "loading" || href ? (
        <LoadingState />
      ) : (
        <NothingWaiting text={t("requests.empty.none")} />
      )}
    </KraalPage>
  );
}
