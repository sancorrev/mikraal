"use client";

import { useEffect, useRef, useState } from "react";
import { Field } from "@/components/controls";
import { Initial } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { Button, Icon, uiStyles, type IconName } from "@/components/ui";
import { MAX, newContact, type ContactDraft } from "@/lib/health/draft";
import { relationshipText } from "@/lib/people";
import { PLAIN_TEXT } from "./plain-text";
import u from "@/components/inside/inside.module.css";
import s from "@/components/inside/blocks.module.css";
import f from "./fill-in.module.css";

/** Whom to call, in order. It is changed with buttons, which work the same with the keyboard and a screen reader. */
export function Contacts({ contacts, onChange }: { contacts: readonly ContactDraft[]; onChange: (contacts: ContactDraft[]) => void }) {
  const t = useT();
  const list = useRef<HTMLOListElement>(null);
  const [said, setSaid] = useState("");
  /** The one that has just moved: the button that was pressed may not be there any more. */
  const [moved, setMoved] = useState<{ key: number; way: "up" | "down" }>();
  useEffect(() => {
    if (!moved) return;
    const card = list.current?.querySelector(`[data-key="${moved.key}"]`);
    const other = moved.way === "up" ? "down" : "up";
    (card?.querySelector<HTMLElement>(`[data-way="${moved.way}"]`) ?? card?.querySelector<HTMLElement>(`[data-way="${other}"]`))?.focus();
  }, [moved]);

  const nameOf = (c: ContactDraft, i: number) => c.name.trim() || t("health.contacts.other", { number: i + 1 });
  const change = (key: number, changes: Partial<ContactDraft>) => onChange(contacts.map((c) => (c.key === key ? { ...c, ...changes } : c)));
  const move = (i: number, way: "up" | "down") => {
    const to = way === "up" ? i - 1 : i + 1;
    const next = [...contacts];
    const [one] = next.splice(i, 1);
    if (!one) return;
    next.splice(to, 0, one);
    onChange(next);
    setMoved({ key: one.key, way });
    setSaid(t("health.contacts.moved", { name: nameOf(one, i), number: to + 1 }));
  };
  const square = (name: IconName, label: string, onClick: () => void, way?: "up" | "down") => (
    <button type="button" className={uiStyles.square} aria-label={label} data-way={way} onClick={onClick}><Icon name={name} /></button>
  );

  return (
    <>
      <ol ref={list} className={f.contacts}>
        {contacts.map((c, i) => (
          <li key={c.key} data-key={c.key} className={f.contact}>
            <div className={s.person}>
              <Initial main={i === 0} white={i > 0}>{String(i + 1)}</Initial>
              {!c.added && (
                <span className={u.grow}>
                  <span className={u.rowTitle}>{c.name}</span>
                  {c.relationship && <span className={u.rowDetail}>{relationshipText(t, c.relationship)}</span>}
                </span>
              )}
            </div>
            {c.added && (
              <>
                <Field white label={t("health.contacts.name")} value={c.name} maxLength={MAX.name} onChange={(e) => change(c.key, { name: e.target.value })} {...PLAIN_TEXT} />
                <Field
                  white
                  label={<>{t("health.contacts.relationship")} <span className={f.optional}>{t("health.optional")}</span></>}
                  value={c.relationship}
                  maxLength={MAX.relationship}
                  onChange={(e) => change(c.key, { relationship: e.target.value })}
                  {...PLAIN_TEXT}
                />
              </>
            )}
            <Field white label={t("health.contacts.phone")} type="tel" value={c.phone} maxLength={MAX.phone} onChange={(e) => change(c.key, { phone: e.target.value })} {...PLAIN_TEXT} />
            <div className={f.order}>
              {i > 0 && square("arrowUp", t("health.contacts.up", { name: nameOf(c, i) }), () => move(i, "up"), "up")}
              {i < contacts.length - 1 && square("arrowDown", t("health.contacts.down", { name: nameOf(c, i) }), () => move(i, "down"), "down")}
              {square("close", t("health.contacts.remove", { name: nameOf(c, i) }), () => onChange(contacts.filter((x) => x.key !== c.key)))}
            </div>
          </li>
        ))}
      </ol>
      {contacts.length < MAX.contacts && <Button kind="secondary" icon="plus" onClick={() => onChange([...contacts, newContact()])}>{t("health.contacts.add")}</Button>}
      <p role="status" className="visually-hidden">{said}</p>
    </>
  );
}
