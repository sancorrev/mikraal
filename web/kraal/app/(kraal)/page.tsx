"use client";

import { Inbox } from "lucide-react";
import { KraalPage } from "@/components/frame/KraalPage";
import { StateMessage } from "@/components/states/StateMessage";
import { useTexts } from "@/components/Texts";
import { Card } from "@/components/ui/card";

/** Until the first package with screens arrives, it says the truth: there is nothing to manage yet. */
export default function HomePage() {
  const t = useTexts();
  return (
    <KraalPage title={t("home.title")}>
      <Card>
        <StateMessage icon={Inbox} title={t("home.empty.title")} text={t("home.empty.text")} />
      </Card>
    </KraalPage>
  );
}
