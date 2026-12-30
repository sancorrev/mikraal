"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Days } from "@/components/inside/activities/Days";
import { Row, Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { Icon } from "@/components/ui";
import { addDays, AHEAD, monthTitle, todayIn } from "@/lib/activities/days";
import { byDay, byMonth } from "@/lib/activities/month";
import { CALENDAR, CALENDAR_LINK, CALENDAR_MONTH } from "@/lib/activities/places";
import { joinNames } from "@/lib/people";
import type { Whose } from "@/lib/whose";
import { CalendarFrame, sectionNames, useCalendar } from "./CalendarFrame";
import { useCalendarAddress } from "./useCalendarAddress";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";
import s from "./calendar.module.css";

/** 35 · What comes, by days. */
export function CalendarList() {
  const t = useT();
  const locale = useLocale();
  const { person, put, of: address } = useCalendarAddress();
  const [today] = useState(() => todayIn());
  const loaded = useCalendar({ from: today, to: addDays(today, AHEAD) }, person);
  const { data, chosen, receivers } = loaded;
  const now = data?.timeZone ? todayIn(data.timeZone) : today;
  const months = useMemo(() => byMonth(byDay(data?.activities ?? [], now)), [data, now]);
  return (
    <CalendarFrame of={loaded} onPerson={(id) => put(CALENDAR, { person: id })}>
      <div className={[u.margin, s.list].join(" ")}>
        {months.length === 0 && <Nothing person={chosen} receivers={receivers} />}
        {months.map(({ month, days }, i) => (
          <section key={month} className={u.section}>
            <div className={s.monthName}>
              <Title as="h2" size={27}>{monthTitle(locale, month, now)}</Title>
              {i === 0 && <Link href={address(CALENDAR_MONTH, { person: chosen?.id })} className={a.link}><Icon name="calendar" size={20} /><span>{t("calendar.seeMonth")}</span></Link>}
            </div>
            <Days days={days} />
          </section>
        ))}
        {loaded.group && <Row href={CALENDAR_LINK} lead={<span aria-hidden="true" className={u.initial}><Icon name="calendar" size={24} /></span>} title={t("calendar.link")} detail={t("calendar.linkHelp")} />}
      </div>
    </CalendarFrame>
  );
}

/** Nothing yet, for everybody or for one of them, and what will be here. */
function Nothing({ person, receivers }: { person?: Whose; receivers: readonly Whose[] }) {
  const t = useT();
  const locale = useLocale();
  const sections = sectionNames(person ? [person] : receivers);
  return (
    <div className={s.nothing}>
      <Title as="h2" size={34}>{!person ? t("calendar.nothing") : person.isMe ? t("calendar.nothingMe") : t("calendar.nothingOne", { name: person.name })}</Title>
      <p>{sections.length > 0 ? t("calendar.nothingHelp", { sections: joinNames(locale, sections) }) : t(receivers.length > 0 ? "calendar.nothingHelpAll" : "calendar.noGroup")}</p>
    </div>
  );
}
