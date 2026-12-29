"use client";

import { Inbox } from "lucide-react";
import { useFrame } from "@/components/frame/FrameContext";
import { KraalPage } from "@/components/frame/KraalPage";
import { LoadingState } from "@/components/states/LoadingState";
import { StateMessage } from "@/components/states/StateMessage";
import { useTexts } from "@/components/Texts";
import { Card } from "@/components/ui/card";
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
        <Card>
          <StateMessage icon={Inbox} title={t("home.empty.title")} text={t("home.empty.text")} />
        </Card>
      )}
    </KraalPage>
  );
}
