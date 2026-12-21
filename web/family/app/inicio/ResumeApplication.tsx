"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/Locale";
import { ButtonLink } from "@/components/ui";
import { localDraft } from "@/lib/enrollment/local-draft";

/** While Inicio is not designed (package 09): with an application half done on this device, a way back to it. */
export function ResumeApplication() {
  const t = useT();
  const [step, setStep] = useState<string>();
  useEffect(() => {
    localDraft.read().then((d) => setStep(d?.step), () => undefined);
  }, []);
  return step ? <ButtonLink href={step} arrow>{t("application.resume")}</ButtonLink> : null;
}
