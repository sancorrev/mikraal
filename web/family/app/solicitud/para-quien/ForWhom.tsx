"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { LeafCorner } from "@/components/LeafCorner";
import { Button, Headline, Icon, Notice } from "@/components/ui";
import type { ForWhom as Choice } from "@/lib/enrollment/types";
import { applicationError, STEPS, useApplication } from "@/lib/enrollment/useApplication";
import { groupPlace } from "@/lib/groups/place";
import { useStepNav } from "@/lib/step-nav";
import { StepAction, StepTop } from "../parts";
import s from "../application.module.css";

const CHOICES = [
  { value: "child", title: "application.forWhom.child", help: "application.forWhom.childHelp" },
  { value: "self", title: "application.forWhom.self", help: "application.forWhom.selfHelp" },
] as const satisfies readonly { value: Choice; title: MessageKey; help: MessageKey }[];

/** 08 · ¿Para quién es la plaza? Step 1 of 5. «Para mí» is not designed yet: it goes to a provisional screen. */
export function ForWhom() {
  const t = useT();
  const nav = useStepNav();
  const { local, update, saveOnServer, failed, retry } = useApplication(STEPS.forWhom);
  const [choice, setChoice] = useState<Choice>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const group = useRef<HTMLDivElement>(null);
  const value = choice ?? local?.draft.forWhom ?? "child";

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = (CHOICES.findIndex((c) => c.value === value) + step + CHOICES.length) % CHOICES.length;
    setChoice(CHOICES[i]!.value);
    group.current?.querySelectorAll<HTMLElement>('[role="radio"]')[i]?.focus();
  };

  const next = async () => {
    if (!local || busy) return;
    if (value === "self") {
      nav.forward("/solicitud/para-mi");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const saved = await update((d) => ({ ...d, draft: { ...d.draft, forWhom: "child" } }));
      await saveOnServer(saved);
      nav.forward(STEPS.name);
    } catch (e) {
      setError(applicationError(e));
    } finally {
      setBusy(false);
    }
  };

  const message = error ?? (failed !== undefined ? applicationError(failed) : undefined);
  return (
    <Screen
      header={<StepTop step={1} back={local ? groupPlace(local.draft.linkCode ? { linkCode: local.draft.linkCode } : { groupId: local.draft.groupId }) : "/buscar-grupo"} />}
      gap={28}
      onSubmit={next}
      actions={
        <>
          {message && <Notice>{t(message)}</Notice>}
          <p className={s.footNote}>{t("application.forWhom.time")}</p>
          <StepAction label={t("application.next")} ready={Boolean(local)} busy={busy} failed={failed !== undefined} retry={retry} />
        </>
      }
    >
      <Headline>{t("application.forWhom.title")}</Headline>
      <div ref={group} role="radiogroup" aria-label={t("application.forWhom.label")} className={s.choices} onKeyDown={onKeyDown}>
        {CHOICES.map((c) => (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={value === c.value}
            tabIndex={value === c.value ? 0 : -1}
            onClick={() => setChoice(c.value)}
            className={s.choice}
          >
            <LeafCorner size={17} className={s.choiceLeaves} />
            <span aria-hidden="true" className={s.dot}><Icon name="check" size={18} /></span>
            <span className={[s.display, s.choiceTitle].join(" ")}>{t(c.title)}</span>
            <span className={s.choiceHelp}>{t(c.help)}</span>
          </button>
        ))}
      </div>
    </Screen>
  );
}
