"use client";

import { useId } from "react";
import { useLocale, useT } from "@/components/Locale";
import { Icon, Notice, uiStyles } from "@/components/ui";
import { longDay } from "@/lib/dates";
import s from "./day-field.module.css";

/**
 * A day, as «Caduca el»: the browser's own date input over the field of the design, which writes the date in words. The
 * input is what the finger, the keyboard and screen readers use.
 */
export function DayField(props: { label: string; value: string; onChange: (isoDay: string) => void; min?: string; max?: string; error?: string }) {
  const { label, value, onChange, min, max = "2099-12-31", error } = props;
  const t = useT();
  const locale = useLocale();
  const id = useId();
  return (
    <div>
      <div className={[uiStyles.field, s.day, error ? uiStyles.fieldError : ""].join(" ")}>
        <span className={uiStyles.fieldBody}>
          <label htmlFor={id} className={uiStyles.fieldLabel}>{label}</label>
          <span aria-hidden="true" className={s.date}>{value ? longDay(locale, value) : t("deliver.chooseDate")}</span>
        </span>
        <Icon name="calendar" />
        <input
          id={id}
          type="date"
          className={s.dateInput}
          value={value}
          min={min}
          max={max}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => onChange(e.target.value)}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker();
            } catch {
              // The browser opens it its own way.
            }
          }}
        />
      </div>
      {error && <Notice id={`${id}-error`}>{error}</Notice>}
    </div>
  );
}
