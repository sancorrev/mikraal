"use client";

import { useRef, type KeyboardEvent } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { arrowStep } from "@/components/controls";
import { useT } from "@/components/Locale";
import { Icon } from "@/components/ui";
import type { Choice } from "@/lib/signatures/attempt";
import type { Answer } from "@/lib/signatures/types";
import s from "./sign.module.css";

const ANSWERS: readonly { value: Answer; label: MessageKey }[] = [
  { value: "yes", label: "sign.yes" },
  { value: "no", label: "sign.no" },
];

/**
 * «Sí, autorizo» and «No autorizo», identical until one is chosen. Neither comes chosen, and pressing the chosen one
 * again takes it away.
 */
export function AnswerPair({ label, value, onChange }: { label: string; value?: Choice; onChange: (value: Answer | undefined) => void }) {
  const t = useT();
  const group = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    const step = arrowStep(e.key);
    if (!step) return;
    e.preventDefault();
    // Only moves: choosing an answer is always pressing it.
    const buttons = [...(group.current?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  };
  return (
    <div ref={group} role="radiogroup" aria-label={label} className={s.answers} onKeyDown={onKeyDown}>
      {ANSWERS.map((a) => {
        const checked = value === a.value;
        return (
          <button key={a.value} type="button" role="radio" aria-checked={checked} onClick={() => onChange(checked ? undefined : a.value)} className={s.answer}>
            <span aria-hidden="true" className={s.dot}>{checked && <Icon name="check" size={18} />}</span>
            {t(a.label)}
          </button>
        );
      })}
    </div>
  );
}
