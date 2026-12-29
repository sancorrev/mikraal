"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Section, Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { Icon } from "@/components/ui";
import { weekdayDate } from "@/lib/dates";
import { capital } from "@/lib/health/describe";
import { boardApi } from "@/lib/notices/client";
import { audience, needsConfirming } from "@/lib/notices/describe";
import { announcementPlace } from "@/lib/notices/places";
import type { FamilyAnnouncement, FamilyBoard } from "@/lib/notices/types";
import { More } from "./More";
import { useMore } from "./useMore";
import u from "@/components/inside/inside.module.css";
import s from "./notices.module.css";

/** «Tablón»: what is pinned, the soonest first, and on request what already passed. */
export function BoardList({ board, person }: { board: FamilyBoard; person?: string }) {
  const t = useT();
  const [earlier, setEarlier] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const show = () => {
    setEarlier(true);
    // On to the first of them, for the keyboard and screen readers.
    requestAnimationFrame(() => list.current?.querySelector("a")?.focus());
  };
  return (
    <Section title={t("notices.board")}>
      {board.pinned.length > 0 ? <Announcements list={board.pinned} /> : <p>{t("notices.boardEmpty")}</p>}
      {board.earlier.length > 0 && !earlier && <button type="button" className={s.link} onClick={show}>{t("notices.earlier")}</button>}
      {earlier && <div ref={list} className={s.earlier}><Earlier board={board} person={person} /></div>}
    </Section>
  );
}

function Earlier({ board, person }: { board: FamilyBoard; person?: string }) {
  const t = useT();
  const { items, ...rest } = useMore({ items: board.earlier, hasMore: board.hasMore }, async (before) => {
    const { earlier, hasMore } = await boardApi.list({ memberId: person, before });
    return { items: earlier, hasMore };
  });
  return (
    <>
      <h3 className={s.day}>{t("notices.earlierTitle")}</h3>
      <Announcements list={items} />
      <More {...rest} />
    </>
  );
}

const Announcements = ({ list }: { list: readonly FamilyAnnouncement[] }) => (
  <ul className={u.rows}>{list.map((a) => <li key={a.id}><Card announcement={a} /></li>)}</ul>
);

/** Without a background once it is read; lila only while it has to be confirmed. */
function Card({ announcement: a }: { announcement: FamilyAnnouncement }) {
  const t = useT();
  const locale = useLocale();
  const asks = a.pinned && needsConfirming(a);
  return (
    <Link href={announcementPlace(a.id)} className={[s.card, asks ? s.asks : a.read ? s.seen : ""].join(" ")}>
      <span className={s.between}>
        <span className={s.line}><Icon name="calendar" size={20} /><span>{capital(weekdayDate(locale, a.date), locale)}</span></span>
        <span className={a.read ? s.soft : s.strong}>{t(a.read ? "notices.read" : "notices.unread")}</span>
      </span>
      <Title as="span" size={27}>{a.title}</Title>
      <span className={asks ? s.small : s.soft}>{audience(t, locale, a)}</span>
      {asks && <span className={s.line}><Icon name="attention" size={20} /><span>{t(a.changedSinceConfirmed ? "notices.toConfirmAgain" : "notices.toConfirm")}</span></span>}
    </Link>
  );
}
