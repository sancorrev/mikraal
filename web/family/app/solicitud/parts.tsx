"use client";

import type { MouseEvent } from "react";
import { useT } from "@/components/Locale";
import { Button, Icon, StepBar, uiStyles, type IconName } from "@/components/ui";
import { useStepNav } from "@/lib/step-nav";

const plain = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/** Back or close: a real link, that slides to the previous step. */
export function BackLink(props: { href: string; label?: string; icon?: IconName; onLight?: boolean }) {
  const t = useT();
  const nav = useStepNav();
  return (
    <a
      href={props.href}
      aria-label={props.label ?? t("common.back")}
      className={[uiStyles.square, props.onLight ? uiStyles.squareWhite : ""].join(" ")}
      onClick={(e) => {
        if (!plain(e)) return;
        e.preventDefault();
        nav.back(props.href);
      }}
    >
      <Icon name={props.icon ?? "chevronLeft"} />
    </a>
  );
}

/** Back and the bar «Paso n de 5». */
export function StepTop({ step, back }: { step: number; back: string }) {
  const t = useT();
  return (
    <>
      <BackLink href={back} />
      <StepBar step={step} total={5} label={t("common.stepOf", { step, total: 5 })} />
    </>
  );
}

/**
 * The step's main action: «Seguir», or «Un momento…» while it loads or saves. If the step could not load
 * (no connection to confirm the session, a failure), trying again.
 */
export function StepAction(props: {
  label: string;
  ready: boolean;
  busy?: boolean;
  failed: boolean;
  retry: () => void;
  kind?: "white";
  center?: boolean;
}) {
  const t = useT();
  if (props.failed && !props.ready) {
    return (
      <Button kind={props.kind} center={props.center} onClick={props.retry}>
        {t("common.retry")}
      </Button>
    );
  }
  return (
    <Button type="submit" kind={props.kind} arrow={!props.center} center={props.center} aria-busy={props.busy} disabled={!props.ready}>
      {props.busy || !props.ready ? t("common.busy") : props.label}
    </Button>
  );
}
