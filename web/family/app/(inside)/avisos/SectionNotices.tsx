"use client";

import Link from "next/link";
import { Section } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { timeOfDay } from "@/lib/dates";
import { noticesApi } from "@/lib/notices/client";
import { byDay, dayTitle, startOf } from "@/lib/notices/describe";
import { noticePlace } from "@/lib/notices/places";
import type { FamilyNotice, FamilyNotices } from "@/lib/notices/types";
import { fullName } from "@/lib/people";
import { More } from "./More";
import { useMore } from "./useMore";
import u from "@/components/inside/inside.module.css";
import s from "./notices.module.css";

/** «De cada sección», by day. A notice has no title: its section leads, with how it starts and who sent it. */
export function SectionNotices({ notices, person }: { notices: FamilyNotices; person?: string }) {
  const t = useT();
  const locale = useLocale();
  const { items, ...rest } = useMore({ items: notices.notices, hasMore: notices.hasMore }, async (before) => {
    const page = await noticesApi.list({ memberId: person, before });
    return { items: page.notices, hasMore: page.hasMore };
  });
  return (
    <Section title={t("notices.sections")}>
      {items.length === 0 && <p>{t("notices.sectionsEmpty")}</p>}
      {byDay(items).map((day) => (
        <div key={day[0]!.id} className={s.ofDay}>
          <h3 className={s.day}>{dayTitle(t, locale, day[0]!.sentAt)}</h3>
          <ul className={u.rows}>{day.map((n) => <li key={n.id}><Card notice={n} /></li>)}</ul>
        </div>
      ))}
      <More {...rest} />
    </Section>
  );
}

function Card({ notice: n }: { notice: FamilyNotice }) {
  const t = useT();
  const locale = useLocale();
  return (
    <Link href={noticePlace(n.id)} className={[s.card, n.read ? s.seen : ""].join(" ")}>
      <span className={s.between}>
        <span className={s.name}>{n.section.name}</span>
        <span className={n.read ? s.soft : s.strong}>{t(n.read ? "notices.read" : "notices.unread")}</span>
      </span>
      <span className={s.start}>{startOf(n.text)}</span>
      <span className={s.soft}>{[n.sender && fullName(n.sender), timeOfDay(locale, n.sentAt)].filter(Boolean).join(" · ")}</span>
    </Link>
  );
}
