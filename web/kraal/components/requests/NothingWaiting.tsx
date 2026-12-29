"use client";

import { AllQuiet } from "../states/AllQuiet";
import { useTexts } from "../Texts";

export function NothingWaiting({ text }: { text: string }) {
  const t = useTexts();
  return <AllQuiet title={t("requests.empty.title")} text={text} />;
}
