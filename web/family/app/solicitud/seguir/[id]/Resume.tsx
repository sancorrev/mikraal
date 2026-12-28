"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, ButtonLink, Notice } from "@/components/ui";
import { enrollmentsApi } from "@/lib/enrollment/client";
import { localDraft } from "@/lib/enrollment/local-draft";
import { draftFrom } from "@/lib/enrollment/resume";
import { STEPS } from "@/lib/enrollment/steps";
import { applicationError, NO_DRAFT } from "@/lib/enrollment/useApplication";
import { groupsApi } from "@/lib/groups/client";
import { useAccessState } from "@/lib/useAccessState";

/**
 * «Seguir con la solicitud» from the home. If this device has it, at its step; if it was started on another one, it is
 * brought from the server first.
 */
export function Resume({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const { state, failed, retry } = useAccessState(["signed-in"]);
  const [error, setError] = useState<MessageKey>();
  const [attempt, setAttempt] = useState(0);
  const owner = state?.account?.id;

  useEffect(() => {
    if (!owner) return;
    let live = true;
    setError(undefined);
    (async () => {
      const here = await localDraft.read(owner).catch(() => undefined);
      if (here?.draft.id === id) return here.step;
      const enrollment = await enrollmentsApi.view(id);
      if (enrollment.status !== "draft") return `${STEPS.sent}/${id}`;
      if (enrollment.forWhom === "self") return "/solicitud/para-mi";
      const group = await groupsApi.profile(enrollment.group.id);
      // There is room for one on the device: the other is left on the server, to resume it from the home.
      if (here) await enrollmentsApi.save(here.draft);
      const draft = draftFrom(owner, enrollment, group);
      await localDraft.write(draft);
      return draft.step;
    })().then(
      (place) => live && router.replace(place),
      (e: unknown) => live && setError(applicationError(e)),
    );
    return () => {
      live = false;
    };
  }, [owner, id, router, attempt]);

  const message = error ?? (failed !== undefined ? applicationError(failed) : undefined);
  return (
    <Screen
      actions={
        message ? (
          <>
            <Notice>{t(message)}</Notice>
            <Button kind="quiet" onClick={() => (state ? setAttempt((a) => a + 1) : retry())}>{t("common.retry")}</Button>
            <ButtonLink href={NO_DRAFT} kind="quiet">{t("common.back")}</ButtonLink>
          </>
        ) : (
          <Button kind="disabled">{t("common.busy")}</Button>
        )
      }
    >
      <div aria-busy={!message} />
    </Screen>
  );
}
