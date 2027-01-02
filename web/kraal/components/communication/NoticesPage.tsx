"use client";

import { Megaphone, Send } from "lucide-react";
import { notices } from "@/lib/communication";
import { personName, readOf, when } from "@/lib/communication/describe";
import { NEW_NOTICE, noticeHref } from "@/lib/communication/routes";
import type { NoticeList, SentNotice } from "@/lib/communication/types";
import { usePages } from "@/lib/use-pages";
import { readsNotices, sendsNotices } from "@/lib/workspace/speaks";
import { DataTable } from "../DataTable";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { useToday } from "../frame/use-today";
import { Meter } from "../Meter";
import { Forbidden } from "../states/Forbidden";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { useTexts, useTextsLocale } from "../Texts";
import { Toolbar } from "../Toolbar";
import { Card } from "../ui/card";
import { MoreRows } from "./MoreRows";
import { PlacePicker } from "./PlacePicker";

const rowsOf = (page: NoticeList) => page.notices;

/** What the sections have sent to their families. The group's coordination reads them all and sends none (S147). */
export function NoticesPage() {
  const t = useTexts();
  const { roles } = useFrame().workspace.person;
  return (
    <KraalPage title={t("nav.communication")} action={sendsNotices(roles) ? { label: t("notices.send"), icon: Send, href: NEW_NOTICE } : undefined}>
      {readsNotices(roles) ? <Sent /> : <Forbidden />}
    </KraalPage>
  );
}

function Sent() {
  const t = useTexts();
  const locale = useTextsLocale();
  const today = useToday();
  const { person: { roles }, group } = useFrame().workspace;
  const { resource, rows, hasMore, more, reload } = usePages(notices.list, rowsOf);
  const sentAt = ({ sentAt: moment }: SentNotice) => when(t, moment, { today, timeZone: group.timeZone }, locale);
  return (
    <div className="flex flex-col gap-4 compact:gap-3">
      <Toolbar>
        <PlacePicker at="notices" />
      </Toolbar>
      <ResourceView resource={resource} onRetry={reload}>
        {() => (
          <>
            <DataTable
              label={t("notices.title")}
              rows={rows}
              rowId={({ id }) => id}
              rowName={(one) => t("notices.row", { section: one.section.name, when: sentAt(one) })}
              rowHref={({ id }) => noticeHref(id)}
              columns={[
                { id: "text", header: t("notices.notice"), width: 22, cell: ({ text }) => <span className="line-clamp-1 wrap-anywhere">{text}</span> },
                { id: "section", header: t("requests.section"), width: 6, cell: ({ section }) => section.name },
                {
                  id: "sent",
                  header: t("notices.sent"),
                  width: 11,
                  cell: (one) => (
                    <>
                      <span className="block">{sentAt(one)}</span>
                      <span className="block text-small text-ink-soft">{personName(one.sender)}</span>
                    </>
                  ),
                },
                { id: "read", header: t("notices.read"), width: 9, cell: (one) => <ReadBy notice={one} /> },
              ]}
              inBrief={(one) => ({
                details: [{ text: one.text }, { text: [personName(one.sender), t("notices.readBy", readOf(one))].filter(Boolean).join(". ") }],
                statuses: [],
              })}
              footer={t(rows.length === 1 ? "notices.count.one" : "notices.count.many", { count: rows.length })}
              empty={
                <Card>
                  <StateMessage icon={Megaphone} title={t("notices.empty.title")} text={t(sendsNotices(roles) ? "notices.empty.text" : "notices.empty.reader")} />
                </Card>
              }
            />
            <MoreRows hasMore={hasMore} more={more} />
          </>
        )}
      </ResourceView>
    </div>
  );
}

function ReadBy({ notice }: { notice: SentNotice }) {
  const t = useTexts();
  const { read, recipients } = readOf(notice);
  return (
    <span className="flex max-w-[10rem] flex-col gap-1">
      <span className="tabular-nums">{t("notices.of", { read, recipients })}</span>
      <Meter value={read} max={recipients} tone="settled" />
    </span>
  );
}
