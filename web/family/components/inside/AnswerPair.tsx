"use client";

import { useRef, type KeyboardEvent } from "react";
import { arrowStep } from "@/components/controls";
import { Icon } from "@/components/ui";
import s from "./answers.module.css";

export interface PairOption<T extends string> {
  value: T;
  label: string;
}

/**
 * Two answers, identical until one is chosen. Neither comes chosen, and pressing the chosen one again takes it away.
 * `low` puts them in a line, and `white` is for a grey card.
 */
export function AnswerPair<T extends string>(props: {
  label: string;
  options: readonly [PairOption<T>, PairOption<T>];
  value?: string;
  onChange: (value: T | undefined) => void;
  low?: boolean;
  white?: boolean;
}) {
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
    <div
      ref={group}
      role="radiogroup"
      aria-label={props.label}
      className={[s.answers, props.low ? s.low : "", props.white ? s.white : ""].join(" ")}
      onKeyDown={onKeyDown}
    >
      {props.options.map((o) => {
        const checked = props.value === o.value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={checked} onClick={() => props.onChange(checked ? undefined : o.value)} className={s.answer}>
            <span aria-hidden="true" className={s.dot}>{checked && <Icon name="check" size={18} />}</span>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
