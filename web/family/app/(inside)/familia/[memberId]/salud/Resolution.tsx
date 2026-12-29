"use client";

import { Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { Icon } from "@/components/ui";
import { dayMonthYear } from "@/lib/dates";
import { changedBlocks } from "@/lib/health/changes";
import type { Person } from "@/lib/health/describe";
import type { HealthChange, HealthFormField } from "@/lib/health/types";
import s from "@/components/inside/blocks.module.css";

/** What the group answered to the last change. */

function Message({ text }: { text?: string }) {
  const t = useT();
  if (!text) return null;
  return (
    <div className={s.closer}>
      <p className={s.small}>{t("health.groupMessage")}</p>
      <p>«{text}»</p>
    </div>
  );
}

/** 27, adjusted: each thing the group left in another way, as it was sent and as it is now. */
export function Adjusted({ change, fields, person }: { change: HealthChange; fields: readonly HealthFormField[]; person: Person }) {
  const t = useT();
  const locale = useLocale();
  const changes = change.result ? changedBlocks(t, change.submitted, change.result, fields, person).flatMap((b) => b.changes.map((c) => ({ ...c, title: b.title }))) : [];
  const count = changes.length;
  return (
    <section className={[s.block, s.lila].join(" ")}>
      <div className={s.withIcon}>
        <Icon name="pencil" size={24} />
        <Title as="h2" size={27}>{t(count === 1 ? "health.adjusted.one" : "health.adjusted.many", { count })}</Title>
      </div>
      <p>{t("health.adjusted.when", { date: dayMonthYear(locale, change.resolvedAt ?? change.submittedAt) })}</p>
      {changes.map((c, i) => (
        <div key={i} className={s.item}>
          <div className={s.closer}>
            <p className={s.small}>{c.item ?? c.title}</p>
            {c.label && <p className={s.semibold}>{c.label}</p>}
          </div>
          <dl className={s.two}>
            <div><dt>{t("health.adjusted.sent")}</dt><Value text={c.before} /></div>
            <div><dt>{t("health.adjusted.left")}</dt><Value text={c.after} /></div>
          </dl>
        </div>
      ))}
      <Message text={change.familyMessage} />
      <p className={s.name}>{t("health.adjusted.wrong")}</p>
    </section>
  );
}

/** Big while it is a word or two, as «Sí»; what was written at length, as text. */
const Value = ({ text }: { text: string }) => (text.length <= 12 ? <Title as="dd" size={27}>{text}</Title> : <dd>{text}</dd>);

/** Not drawn: rejected, with the card of 17 and the group's message. */
export function Rejected({ change, never }: { change: HealthChange; never?: boolean }) {
  const t = useT();
  const locale = useLocale();
  return (
    <section className={[s.block, s.lila].join(" ")}>
      <div className={s.withIcon}><Icon name="attention" size={24} /><Title as="h2" size={27}>{t("health.rejected")}</Title></div>
      <p>{t(never ? "health.rejected.never" : "health.rejected.when", { date: dayMonthYear(locale, change.resolvedAt ?? change.submittedAt) })}</p>
      <Message text={change.familyMessage} />
    </section>
  );
}
