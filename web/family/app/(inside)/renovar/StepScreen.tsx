"use client";

import type { ReactNode } from "react";
import { CloseLink } from "@/components/inside/CloseLink";
import { useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, Notice, StepBar } from "@/components/ui";
import { STEP_PLACE } from "@/lib/renewal/places";
import { STEPS } from "@/lib/renewal/steps";
import type { RenewalStepName } from "@/lib/renewal/types";
import { Overtaken } from "./Overtaken";
import { useRenewal } from "./RenewalProvider";
import type { Saving } from "./useSaving";
import b from "@/components/inside/blocks.module.css";
import s from "./renewal.module.css";

/** The top of a step: how to leave it or go back, and which one it is. */
export function StepTop({ step, over }: { step: RenewalStepName | "summary"; over?: string }) {
  const t = useT();
  const { renewal, steps } = useRenewal();
  // The step on screen is always counted, even if what brought it here no longer needs it.
  const all = [...STEPS.filter((x) => x === step || steps.includes(x)), "summary"] as const;
  const at = all.indexOf(step);
  const before = at > 0 ? all[at - 1] : undefined;
  const total = all.length;
  return (
    <>
      <CloseLink back={before !== undefined} href={before ? STEP_PLACE[before] : "/inicio"} />
      <div className={b.stepTop}>
        <p className={s.round}>{over ?? t("renewal.round", { round: renewal.roundName })}</p>
        <StepBar step={at + 1} total={total} label={t("common.stepOf", { step: at + 1, total })} />
      </div>
    </>
  );
}

/** A step of the renewal. While somebody else's answer is in the way, that is what is on screen. */
export function StepScreen(props: { step: RenewalStepName | "summary"; saving: Saving; children: ReactNode; actions: ReactNode; gap?: number }) {
  if (props.saving.overtaken.length > 0) return <Overtaken step={props.step} saving={props.saving} />;
  return (
    <Screen
      gap={props.gap ?? 28}
      offlineMessage="renewal.offline"
      header={<StepTop step={props.step} />}
      actions={
        <>
          {props.saving.problem && <Notice>{props.saving.problem}</Notice>}
          {props.actions}
        </>
      }
    >
      {props.children}
    </Screen>
  );
}

/** «Seguir»: with something left it says what, and without a connection it does nothing. */
export function NextButton({ saving, missing, label, trailing, onClick }: { saving: Saving; missing?: string; label: string; trailing?: "check"; onClick: () => void }) {
  const t = useT();
  const online = useOnline();
  if (missing) return <Button kind="disabled">{missing}</Button>;
  if (!online) return <Button kind="disabled">{label}</Button>;
  return (
    <Button arrow={!trailing} trailing={trailing} aria-busy={saving.sending} onClick={onClick}>{saving.sending ? t("common.busy") : label}</Button>
  );
}
