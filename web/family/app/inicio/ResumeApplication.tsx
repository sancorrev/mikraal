"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/Locale";
import { ButtonLink } from "@/components/ui";
import { localDraft } from "@/lib/enrollment/local-draft";
import { useAccessState } from "@/lib/useAccessState";

/** While Inicio is not designed (package 09): with an application half done on this device, a way back to it. */
export function ResumeApplication() {
  const t = useT();
  const { state } = useAccessState(["signed-in"]);
  const [step, setStep] = useState<string>();
  useEffect(() => {
    if (state?.account) localDraft.read(state.account.id).then((d) => setStep(d?.step), () => undefined);
  }, [state]);
  return step ? <ButtonLink href={step} arrow>{t("application.resume")}</ButtonLink> : null;
}
