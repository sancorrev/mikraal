import type { Locale } from "@mikraal/common/i18n";
import { ChevronRight } from "lucide-react";
import { Meter } from "@/components/Meter";
import { Section } from "@/components/Section";
import { StatusChip } from "@/components/StatusChip";
import { useTextsLocale } from "@/components/Texts";
import { Button } from "@/components/ui/button";
import type { UpcomingEvent } from "./board";
import { TEXTS } from "./texts";

/** What comes next, how each one is going and what can be done about it from here. */
export function UpcomingEvents({ events }: { events: readonly UpcomingEvent[] }) {
  return (
    <Section level={2} title={TEXTS.events}>
      <ul className="@container -mb-4 divide-y divide-line border-t border-line">
        {events.map((event) => (
          <EventRow key={event.id} event={event} />
        ))}
      </ul>
    </Section>
  );
}

function EventRow({ event }: { event: UpcomingEvent }) {
  const { name, section, place, time } = event;
  return (
    <li className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-4 gap-y-3 py-4 compact:py-3 @min-[44rem]:grid-cols-[4rem_minmax(0,1fr)_14rem_12.5rem] @min-[44rem]:items-center">
      <Days event={event} />
      <div className="flex min-w-0 flex-col">
        <h3 className="text-strong">{name}</h3>
        <p className="text-small text-ink-soft">{[section ?? TEXTS.wholeGroup, place, time].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="col-start-2 flex min-w-0 flex-col items-start gap-2 compact:gap-1 @min-[44rem]:col-start-3">
        <HowItGoes event={event} />
      </div>
      <div className="col-start-2 flex items-center justify-between gap-2 @min-[44rem]:col-start-4 @min-[44rem]:justify-end">
        <WhatToDo event={event} />
        <Button variant="ghost" size="icon-sm" aria-label={TEXTS.openOne(name)} className="ml-auto text-ink-soft @min-[44rem]:ml-0">
          <ChevronRight aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
        </Button>
      </div>
    </li>
  );
}

const inUtc = (day: string, locale: Locale, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(day));

/** «14–15 / nov», as in a calendar on the wall. The days of a date are the same everywhere. */
function Days({ event: { from, to } }: { event: UpcomingEvent }) {
  const locale = useTextsLocale();
  const day = (value: string) => inUtc(value, locale, { day: "numeric" });
  const weekday = (value: string) => inUtc(value, locale, { weekday: "short" });
  return (
    <p className="flex flex-col">
      <span className="text-strong whitespace-nowrap tabular-nums tablet:text-heading">{to ? `${day(from)}–${day(to)}` : day(from)}</span>
      <span className="text-label whitespace-nowrap text-ink-soft">
        {weekday(from)}, {inUtc(from, locale, { month: "short" })}
      </span>
    </p>
  );
}

function HowItGoes({ event: { signUp, isInternal } }: { event: UpcomingEvent }) {
  if (isInternal) return <StatusChip kind="note" label={TEXTS.internal} />;
  if (!signUp) return null;
  const { taken, places, waiting, unsigned, unpaid } = signUp;
  return (
    <>
      <div className="flex w-full max-w-[12rem] flex-col gap-1">
        <span className="text-small tabular-nums">{TEXTS.placesTaken(taken, places)}</span>
        <Meter value={taken} max={places} />
      </div>
      <div className="flex flex-wrap gap-1">
        {unsigned > 0 && <StatusChip kind="action" label={TEXTS.unsigned(unsigned)} />}
        {!!unpaid && <StatusChip kind="action" label={TEXTS.unpaid(unpaid)} />}
        {unsigned === 0 && !unpaid && <StatusChip kind="done" label={TEXTS.allSet} />}
        {waiting > 0 && <StatusChip kind="neutral" label={TEXTS.inQueue(waiting)} />}
      </div>
    </>
  );
}

/** The one thing this event asks for now. */
function WhatToDo({ event: { signUp, isInternal } }: { event: UpcomingEvent }) {
  if (isInternal) return null;
  if (signUp?.toRemind) return <Button size="sm">{TEXTS.remind(signUp.toRemind)}</Button>;
  if (signUp && signUp.waiting > 0 && signUp.taken < signUp.places) return <Button size="sm">{TEXTS.offer}</Button>;
  return <Button size="sm">{TEXTS.notify}</Button>;
}
