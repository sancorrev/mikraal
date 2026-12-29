"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, ButtonLink, Notice } from "@/components/ui";
import { localDraft, type LocalDraft } from "@/lib/enrollment/local-draft";
import { applicationError, NO_DRAFT, STEPS } from "@/lib/enrollment/useApplication";
import { groupsApi } from "@/lib/groups/client";
import { groupPlace, refOf } from "@/lib/groups/place";
import { useAccessState } from "@/lib/useAccessState";
import { uuidv7 } from "@/lib/uuid";

/**
 * «Pedir plaza» lands here with the group's public id, and its link if it was reached with it. If this device has an application for that group in
 * progress, it resumes at its step; otherwise it starts one. Only one application in progress per device.
 */
export function Start() {
  const t = useT();
  const router = useRouter();
  const query = useSearchParams();
  const groupId = query.get("grupo") ?? undefined;
  const linkCode = query.get("enlace") ?? undefined;
  const from = refOf(query);
  const { state, failed, retry } = useAccessState(["signed-in"]);
  const [error, setError] = useState<MessageKey>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!state?.account) return;
    const account = state.account;
    let live = true;
    (async () => {
      const found = await localDraft.read(account.id).catch(() => undefined);
      if (found && (!groupId || found.draft.groupId === groupId)) {
        router.replace(found.step);
        return;
      }
      if (!groupId) {
        router.replace(NO_DRAFT);
        return;
      }
      const group = await (linkCode ? groupsApi.openLink(linkCode) : groupsApi.profile(groupId));
      if (!group.enrollmentOpen) throw Object.assign(new Error("closed"), { closed: true });
      const draft: LocalDraft = {
        owner: account.id,
        draft: {
          id: uuidv7(),
          groupId: group.id,
          ...(linkCode ? { linkCode } : {}),
          forWhom: "child",
          guardians: [{ name: account.name ?? "", surnames: account.surnames ?? "", isMe: true }],
        },
        group: { id: group.id, name: group.name, roundName: group.roundName, sections: group.sections },
        step: STEPS.forWhom,
        siblings: false,
      };
      await localDraft.write(draft);
      router.replace(STEPS.forWhom);
    })().catch((e: unknown) => {
      if (live) setError(e && typeof e === "object" && "closed" in e ? "group.closedExplained" : applicationError(e));
    });
    return () => {
      live = false;
    };
  }, [state, groupId, linkCode, router, attempt]);

  const message = error ?? (failed !== undefined ? applicationError(failed) : undefined);
  return (
    <Screen
      actions={
        message ? (
          <>
            <Notice>{t(message)}</Notice>
            {message !== "group.closedExplained" && (
              <Button kind="quiet" onClick={() => (state ? setAttempt((a) => a + 1) : retry())}>{t("common.retry")}</Button>
            )}
            <ButtonLink href={from ? groupPlace(from) : "/buscar-grupo"} kind="quiet">
              {t("common.back")}
            </ButtonLink>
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
