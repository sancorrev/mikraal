"use client";

import { useId, useState, type InputHTMLAttributes } from "react";
import { Icon } from "./ui";
import s from "./ui.module.css";

export function Field(
  props: { label: string; error?: string; trailing?: React.ReactNode } & InputHTMLAttributes<HTMLInputElement>,
) {
  const { label, error, trailing, ...input } = props;
  const id = useId();
  return (
    <div>
      <div className={[s.field, error ? s.fieldError : ""].join(" ")}>
        <span className={s.fieldBody}>
          <label htmlFor={id} className={s.fieldLabel}>{label}</label>
          <input
            id={id}
            className={s.fieldInput}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            {...input}
          />
        </span>
        {trailing}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className={s.errorText}>
          <Icon name="alert" size={20} />
          {error}
        </p>
      )}
    </div>
  );
}

export function PasswordField(props: { label: string; showLabel: string; value: string; onChange: (v: string) => void }) {
  const [visible, setVisible] = useState(false);
  return (
    <Field
      label={props.label}
      type={visible ? "text" : "password"}
      value={props.value}
      autoComplete="new-password"
      onChange={(e) => props.onChange(e.target.value)}
      trailing={
        <button
          type="button"
          aria-label={props.showLabel}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
          className={s.square}
          style={{ width: 48, height: 48, background: "transparent" }}
        >
          <Icon name="eye" />
        </button>
      }
    />
  );
}

export function Option(props: { label: string; checked: boolean; onSelect: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={props.checked} onClick={props.onSelect} className={s.option}>
      {props.label}
    </button>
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

export function Switch(props: { title: string; subtitle?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={props.checked} onClick={() => props.onChange(!props.checked)} className={s.switch}>
      <span>
        <span className={s.switchTitle}>{props.title}</span>
        {props.subtitle && <span className={s.help}>{props.subtitle}</span>}
      </span>
      <span aria-hidden="true" className={s.track}><span className={s.thumb} /></span>
    </button>
  );
}
