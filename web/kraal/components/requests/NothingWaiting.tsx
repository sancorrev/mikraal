"use client";

import { Inbox } from "lucide-react";
import { StateMessage } from "../states/StateMessage";
import { useTexts } from "../Texts";
import { Card } from "../ui/card";

export function NothingWaiting({ text }: { text: string }) {
  const t = useTexts();
  return (
    <Card>
      <StateMessage icon={Inbox} title={t("requests.empty.title")} text={text} />
    </Card>
  );
}
