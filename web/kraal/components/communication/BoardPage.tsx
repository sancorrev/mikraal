"use client";

import { Megaphone, Plus, Search } from "lucide-react";
import { useCallback, useState } from "react";
import { choicesOf, EVERY, inUse } from "@/lib/choices";
import { board } from "@/lib/communication";
import { announcementState, byDay, STATUSES, whom } from "@/lib/communication/describe";
import { announcementHref, NEW_ANNOUNCEMENT } from "@/lib/communication/routes";
import type { Announcement, AnnouncementList, AnnouncementStatus } from "@/lib/communication/types";
import type { Locale, Translate } from "@/lib/i18n";
import { usePages } from "@/lib/use-pages";
import { DateCell, DateLeaf } from "../activities/DateMark";
import { ChoiceFilter } from "../ChoiceFilter";
import { DataTable, type Column } from "../DataTable";
import { FilterSelect } from "../FilterSelect";
import { KraalPage } from "../frame/KraalPage";
import { useToday } from "../frame/use-today";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Toolbar } from "../Toolbar";
import { Card } from "../ui/card";
import { MoreRows } from "./MoreRows";
import { PlacePicker } from "./PlacePicker";

const rowsOf = (page: AnnouncementList) => page.announcements;
const datesOf = ({ date }: Announcement) => ({ startDate: date, endDate: date });

/** What the group tells its families, by the day it is about. */
export function BoardPage() {
  const t = useTexts();
  const locale = useTextsLocale();
  const today = useToday();
  const [status, setStatus] = useState<AnnouncementStatus | typeof EVERY>(EVERY);
  const [section, setSection] = useState(EVERY);
  // The server is the one that has them all: a state is asked for, not looked for among those that have come.
  const load = useCallback((before: string | undefined, signal: AbortSignal) => board.list({ status: status === EVERY ? undefined : status, before }, signal), [status]);
  const { resource, rows, hasMore, more, reload } = usePages(load, rowsOf);
  const writesFor = resource.status === "ready" ? resource.data.writesFor : undefined;
  const sections = choicesOf([...(writesFor?.sections ?? []), ...rows.flatMap((one) => one.sections)]);
  const chosen = inUse(section, sections);
  const shown = byDay(rows, today).filter((one) => chosen === EVERY || one.allSections || one.sections.some(({ id }) => id === chosen));
  const isNarrowed = status !== EVERY || chosen !== EVERY;

  return (
    <KraalPage title={t("nav.communication")} action={{ label: t("board.new"), icon: Plus, href: NEW_ANNOUNCEMENT }}>
      <div className="flex flex-col gap-4 compact:gap-3">
        <Toolbar>
          <PlacePicker at="board" />
          <ChoiceFilter label={t("requests.section")} every={t("requests.everySection")} choices={sections} value={chosen} onChange={setSection} />
          <FilterSelect
            label={t("board.state")}
            options={[{ id: EVERY, label: t("board.everyState") }, ...STATUSES.map((id) => ({ id, label: t(`board.filter.${id}`) }))]}
            value={status}
            every={EVERY}
            onChange={setStatus}
          />
        </Toolbar>
        <ResourceView resource={resource} onRetry={reload}>
          {() => (
            <>
              <DataTable
                label={t("board.title")}
                rows={shown}
                columns={columns(t, locale)}
                rowId={({ id }) => id}
                rowName={({ title }) => title}
                rowHref={({ id }) => announcementHref(id)}
                inBrief={(one) => ({
                  lead: <DateLeaf dates={datesOf(one)} />,
                  details: [{ text: whom(t, one, locale) }, ...(one.requestConfirmation ? [{ text: t("board.asks") }] : [])],
                  statuses: [announcementState(t, one, locale)],
                })}
                footer={t(shown.length === 1 ? "board.count.one" : "board.count.many", { count: shown.length })}
                empty={
                  <Card>
                    {isNarrowed ? (
                      <StateMessage icon={Search} title={t("board.none.title")} text={t("board.none.text")} />
                    ) : (
                      <StateMessage icon={Megaphone} title={t("board.empty.title")} text={t("board.empty.text")} />
                    )}
                  </Card>
                }
              />
              <MoreRows hasMore={hasMore} more={more} />
            </>
          )}
        </ResourceView>
      </div>
    </KraalPage>
  );
}

const columns = (t: Translate, locale: Locale): Column<Announcement>[] => [
  { id: "date", header: t("board.date"), width: 8, cell: (one) => <DateCell dates={datesOf(one)} /> },
  { id: "title", header: t("board.announcement"), width: 17, cell: ({ title }) => <span className="text-strong wrap-anywhere">{title}</span> },
  { id: "whom", header: t("board.whom"), width: 9, cell: (one) => whom(t, one, locale) },
  { id: "reading", header: t("board.reading"), width: 9, cell: ({ requestConfirmation }) => (requestConfirmation ? t("board.asks") : <span className="text-ink-soft">{t("board.asksNot")}</span>) },
  { id: "state", header: t("board.state"), width: 13, cell: (one) => <StatusChip {...announcementState(t, one, locale)} /> },
];
