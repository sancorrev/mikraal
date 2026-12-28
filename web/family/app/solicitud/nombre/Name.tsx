"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Field, Switch } from "@/components/controls";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, Feather, Headline, Notice } from "@/components/ui";
import { applicationError, STEPS, useApplication } from "@/lib/enrollment/useApplication";
import { useStepNav } from "@/lib/step-nav";
import { StepAction, StepTop } from "../parts";
import s from "../application.module.css";

/** Coming from 13 (its pencil), «Seguir» goes on to the date and then back to 13. */
export const FROM_REVIEW = "volver=revisar";

/** 09 · ¿Cómo se llama? Step 2. Brothers or sisters in the group is optional. */
export function Name() {
  const t = useT();
  const nav = useStepNav();
  const fromReview = useSearchParams().get("volver") === "revisar";
  const { local, update, saveOnServer, failed, retry } = useApplication(STEPS.name);
  const [name, setName] = useState("");
  const [surnames, setSurnames] = useState("");
  const [siblings, setSiblings] = useState(false);
  const [who, setWho] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey>();

  useEffect(() => {
    if (!local || loaded) return;
    setName(local.draft.member?.name ?? "");
    setSurnames(local.draft.member?.surnames ?? "");
    setSiblings(local.siblings);
    setWho(local.draft.member?.siblingsInGroup ?? "");
    setLoaded(true);
  }, [local, loaded]);

  // Every change stays on the device, so closing the app here loses nothing.
  useEffect(() => {
    if (!loaded) return;
    void update((d) => ({
      ...d,
      siblings,
      draft: {
        ...d.draft,
        member: {
          ...d.draft.member,
          name: name.trim() || undefined,
          surnames: surnames.trim() || undefined,
          siblingsInGroup: siblings && who.trim() ? who.trim() : undefined,
        },
      },
    }));
  }, [loaded, name, surnames, siblings, who, update]);

  const missing = { name: !name.trim(), surnames: !surnames.trim(), who: siblings && !who.trim() };

  const next = async () => {
    if (!local || busy) return;
    setTried(true);
    if (missing.name || missing.surnames || missing.who) {
      document.querySelector<HTMLInputElement>('main [aria-invalid="true"]')?.focus();
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await saveOnServer();
      nav.forward(fromReview ? `${STEPS.birth}?${FROM_REVIEW}` : STEPS.birth);
    } catch (e) {
      setError(applicationError(e));
    } finally {
      setBusy(false);
    }
  };

  // The field gets its error once «Seguir» was tried; focus goes to the first one wrong.
  useEffect(() => {
    if (tried) document.querySelector<HTMLInputElement>('main [aria-invalid="true"]')?.focus();
  }, [tried]);

  const message = error ?? (failed !== undefined ? applicationError(failed) : undefined);
  return (
    <Screen
      decoration={<Feather color="var(--color-lila)" className={s.feather09} />}
      header={<StepTop step={2} back={fromReview ? STEPS.review : STEPS.forWhom} />}
      gap={28}
      onSubmit={next}
      actions={
        <>
          {message && <Notice>{t(message)}</Notice>}
          <StepAction label={t("application.next")} ready={Boolean(local)} busy={busy} failed={failed !== undefined} retry={retry} />
        </>
      }
    >
      <Headline>{t("application.name.title")}</Headline>
      <div className={s.stack}>
        <Field
          label={t("field.name")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
          disabled={!loaded}
          autoCapitalize="words"
          maxLength={80}
          error={tried && missing.name ? t("errors.required") : undefined}
        />
        <Field
          label={t("field.surnames")}
          value={surnames}
          onChange={(e) => setSurnames(e.target.value)}
          autoComplete="off"
          disabled={!loaded}
          autoCapitalize="words"
          maxLength={120}
          error={tried && missing.surnames ? t("errors.required") : undefined}
        />
      </div>
      <div className={s.stack}>
        <Switch
          title={t("application.name.siblings")}
          subtitle={t("application.name.optional")}
          checked={siblings}
          onChange={setSiblings}
          disabled={!loaded}
        />
        {siblings && (
          <Field
            label={t("application.name.siblingsWho")}
            value={who}
            onChange={(e) => setWho(e.target.value)}
            autoComplete="off"
            disabled={!loaded}
            maxLength={200}
            error={tried && missing.who ? t("errors.required") : undefined}
          />
        )}
      </div>
    </Screen>
  );
}
