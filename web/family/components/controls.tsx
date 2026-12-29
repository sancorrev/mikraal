"use client";

import { useId, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Icon } from "./ui";
import s from "./ui.module.css";

type FieldProps = {
  label: ReactNode;
  /** Message under the field, with the 2 ring in `tinta`. */
  error?: string;
  /** Ring without its own message, when one message below covers several fields (sign-in). */
  invalid?: boolean;
  trailing?: React.ReactNode;
  /** On a grey card. */
  white?: boolean;
} & InputHTMLAttributes<HTMLInputElement>;

export function Field(props: FieldProps) {
  const { label, error, invalid, trailing, white, "aria-describedby": describedBy, ...input } = props;
  const id = useId();
  const bad = Boolean(error) || invalid;
  return (
    <div>
      <div className={[s.field, white ? s.fieldWhite : "", bad ? s.fieldError : ""].join(" ")}>
        <span className={s.fieldBody}>
          <label htmlFor={id} className={s.fieldLabel}>{label}</label>
          <input
            id={id}
            className={s.fieldInput}
            aria-invalid={bad ? true : undefined}
            aria-describedby={[error ? `${id}-error` : "", describedBy ?? ""].filter(Boolean).join(" ") || undefined}
            {...input}
          />
        </span>
        {trailing}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className={s.errorText}>
          <Icon name="alert" size={20} />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

/** Several lines, as «Qué hacer» in the health record. It grows with what is written where the browser can. */
export function LongField(props: { label: ReactNode } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { label, ...area } = props;
  const id = useId();
  return (
    <div className={[s.field, s.fieldLong].join(" ")}>
      <span className={s.fieldBody}>
        <label htmlFor={id} className={s.fieldLabel}>{label}</label>
        <textarea id={id} rows={2} className={s.fieldArea} {...area} />
      </span>
    </div>
  );
}

export function PasswordField(
  props: { label: string; showLabel: string; value: string; onChange: (v: string) => void } & Omit<FieldProps, "onChange" | "value" | "label" | "type" | "trailing">,
) {
  const { label, showLabel, value, onChange, ...rest } = props;
  const [visible, setVisible] = useState(false);
  return (
    <Field
      autoComplete="new-password"
      {...rest}
      label={label}
      type={visible ? "text" : "password"}
      value={value}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      onChange={(e) => onChange(e.target.value)}
      trailing={
        <button
          type="button"
          aria-label={showLabel}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
          className={[s.square, s.reveal].join(" ")}
        >
          <Icon name="eye" />
        </button>
      }
    />
  );
}

export function Option(props: { label: ReactNode; checked: boolean; onSelect: () => void; tabIndex?: number; lang?: string; className?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={props.checked}
      tabIndex={props.tabIndex}
      lang={props.lang}
      onClick={props.onSelect}
      className={props.className ?? s.option}
    >
      {props.label}
    </button>
  );
}

/** Which way an arrow key moves inside a group of options; 0 for any other key. */
export const arrowStep = (key: string) => (key === "ArrowRight" || key === "ArrowDown" ? 1 : key === "ArrowLeft" || key === "ArrowUp" ? -1 : 0);

/** Options where one is chosen. Arrow keys move and choose; only the chosen one is in the tab order. */
export function OptionGroup<T extends string>(props: {
  /** Id of the element that names the group, or its name. */
  labelledBy?: string;
  label?: string;
  /** Another look for the group and its options, as the person selector of the home. */
  className?: string;
  optionClassName?: string;
  options: readonly { value: T; label: ReactNode; lang?: string }[];
  value?: T;
  onChange: (value: T) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    const step = arrowStep(e.key);
    if (!step) return;
    e.preventDefault();
    const i = props.options.findIndex((o) => o.value === props.value);
    const j = (i + step + props.options.length) % props.options.length;
    const next = props.options[j];
    if (next) props.onChange(next.value);
    ref.current?.querySelectorAll<HTMLElement>('[role="radio"]')[j]?.focus();
  };
  return (
    <div ref={ref} role="radiogroup" aria-labelledby={props.labelledBy} aria-label={props.label} className={props.className ?? s.options} onKeyDown={onKeyDown}>
      {props.options.map((o, i) => (
        <Option
          key={o.value}
          label={o.label}
          lang={o.lang}
          className={props.optionClassName}
          checked={o.value === props.value}
          tabIndex={o.value === props.value || (props.value === undefined && i === 0) ? 0 : -1}
          onSelect={() => props.onChange(o.value)}
        />
      ))}
    </div>
  );
}

export function Checkbox(props: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={props.checked} onClick={() => props.onChange(!props.checked)} className={s.check}>
      <span aria-hidden="true" className={s.checkBox}><Icon name="check" size={18} /></span>
      <span>{props.label}</span>
    </button>
  );
}

/** A row that is marked, with a detail under its name (28 B). `bare`, without its background (30). */
export function CheckRow(props: { bare?: boolean; title: string; detail?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="checkbox" aria-checked={props.checked} disabled={props.disabled} onClick={() => props.onChange(!props.checked)} className={[s.checkRow, props.bare ? s.checkBare : ""].join(" ")}>
      <span aria-hidden="true" className={s.checkBox}><Icon name="check" size={18} /></span>
      <span className={s.checkText}>
        <span className={s.checkTitle}>{props.title}</span>
        {props.detail && <span className={s.help}>{props.detail}</span>}
      </span>
    </button>
  );
}

export function Switch(props: { title: string; subtitle?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={props.checked} disabled={props.disabled} onClick={() => props.onChange(!props.checked)} className={s.switch}>
      <span>
        <span className={s.switchTitle}>{props.title}</span>
        {props.subtitle && <span className={s.help}>{props.subtitle}</span>}
      </span>
      <span aria-hidden="true" className={s.track}><span className={s.thumb} /></span>
    </button>
  );
}
