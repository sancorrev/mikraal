"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { errorMessage } from "../errors";
import { ApiError } from "../http";
import { useAccessState } from "../useAccessState";
import { enrollmentsApi } from "./client";
import { localDraft, type LocalDraft } from "./local-draft";

export const STEPS = {
  forWhom: "/solicitud/para-quien",
  name: "/solicitud/nombre",
  birth: "/solicitud/fecha",
  guardians: "/solicitud/tutores",
  person: "/solicitud/persona",
  review: "/solicitud/revisar",
  sent: "/solicitud/enviada",
} as const;

/** Where a person without an application in progress goes. */
export const NO_DRAFT = "/inicio";

/** The message for an error about the application, or the general one. */
export function applicationError(error: unknown): MessageKey {
  const code = error instanceof ApiError ? error.code : "";
  if (code === "enrollment-closed") return "group.closedExplained";
  if (code === "application-limit-reached") return "errors.applicationLimit";
  if (code === "transition-not-allowed") return "errors.alreadySent";
  if (code === "enrollment-incomplete") return "errors.incomplete";
  return errorMessage(error);
}

/**
 * The application being filled in on one step. It reads the draft from this device; without one it goes to
 * the start. Each change is written to the device at once, and on «Seguir» also to the server, so it can be
 * resumed (package 04). Without connection it carries on: the draft is on the device and travels on sending.
 */
export function useApplication(step: string | undefined) {
  const router = useRouter();
  const { state, failed, retry } = useAccessState(["signed-in"]);
  const [local, setLocal] = useState<LocalDraft>();
  const current = useRef<LocalDraft>(undefined);

  useEffect(() => {
    if (!state?.account) return;
    let live = true;
    localDraft.read(state.account.id).then(
      (found) => {
        if (!live) return;
        if (!found) {
          router.replace(NO_DRAFT);
          return;
        }
        const next = step && found.step !== step ? { ...found, step } : found;
        current.current = next;
        setLocal(next);
        if (next !== found) void localDraft.write(next);
      },
      () => live && router.replace(NO_DRAFT),
    );
    return () => {
      live = false;
    };
  }, [state, step, router]);

  /** Changes the draft and keeps it on the device. */
  const update = useCallback(async (change: (draft: LocalDraft) => LocalDraft) => {
    if (!current.current) return undefined;
    const next = change(current.current);
    current.current = next;
    setLocal(next);
    await localDraft.write(next);
    return next;
  }, []);

  /** Saves the draft on the server. Offline is not an error here: it is kept on the device. */
  const saveOnServer = useCallback(async (draft: LocalDraft | undefined = current.current) => {
    if (!draft) return;
    try {
      await enrollmentsApi.save(draft.draft);
    } catch (e) {
      if (e instanceof ApiError && e.code === "offline") return;
      throw e;
    }
  }, []);

  return { state, failed, retry, local, update, saveOnServer };
}
