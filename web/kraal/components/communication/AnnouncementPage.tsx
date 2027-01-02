"use client";

import { Pencil, Send } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { shortDay } from "@/lib/activities/days";
import { board } from "@/lib/communication";
import { announcementState, hours, localMoment, personName, when, whom } from "@/lib/communication/describe";
import { COMMUNICATION, editAnnouncementHref } from "@/lib/communication/routes";
import type { Announcement, AnnouncementDetail } from "@/lib/communication/types";
import { families, people } from "@/lib/counts";
import { fullDate } from "@/lib/dates";
import { useResource } from "@/lib/use-resource";
import { DoneNotice } from "../DoneNotice";
import { Facts, type Fact } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { useToday } from "../frame/use-today";
import { PageLayout } from "../PageLayout";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { StatusText } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { ArrivedPanel } from "./ArrivedPanel";
import { AttachmentsList } from "./AttachmentsList";
import { Confirmations } from "./Confirmations";
import { unlessChanged } from "./overtaken";
import { PublishForm } from "./PublishForm";
import { FigurePanel } from "../FigurePanel";

/** One announcement: what the families read, how it has arrived and who has confirmed it. */
export function AnnouncementPage({ id }: { id: string }) {
  const t = useTexts();
  const [detail, reload] = useResource(useCallback((signal: AbortSignal) => board.one(id, signal), [id]));
  const [asking, setAsking] = useState<"publish" | "withdraw">();
  const [done, setDone] = useState<string>();
  const announcement = detail.status === "ready" ? detail.data.announcement : undefined;
  const settle = (text?: string) => {
    setAsking(undefined);
    setDone(text);
    reload();
  };
  const publishing = announcement?.status === "draft" ? "board.publish" : announcement?.status === "scheduled" ? "board.reschedule" : undefined;
  return (
    <KraalPage
      title={announcement?.title ?? t("board.announcement")}
      trail={[{ label: t("nav.communication"), href: COMMUNICATION }]}
      action={publishing && { label: t(publishing), icon: Send, onSelect: () => setAsking("publish") }}
    >
      <ResourceView resource={detail} onRetry={reload}>
        {(data) => (
          <>
            <DoneNotice text={done} />
            <Content detail={data} onWithdraw={() => setAsking("withdraw")} />
            <ReviewDialog isOpen={asking !== undefined} onOpenChange={() => setAsking(undefined)}>
              {asking === "publish" && <PublishForm {...data} onDone={settle} onOvertaken={() => settle()} />}
              {asking === "withdraw" && <WithdrawForm announcement={data.announcement} onDone={settle} onOvertaken={() => settle()} />}
            </ReviewDialog>
          </>
        )}
      </ResourceView>
    </KraalPage>
  );
}

function Content({ detail, onWithdraw }: { detail: AnnouncementDetail; onWithdraw: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const today = useToday();
  const { timeZone } = useFrame().workspace.group;
  const { announcement, audience, followUp, confirmations } = detail;
  const { status, startTime, endTime, place } = announcement;
  const wasPublished = announcement.publishedAt !== undefined;
  const hour = hours(t, { startTime, endTime });
  const facts: Fact[] = [{ label: t("board.day"), value: fullDate(announcement.date, timeZone, locale) }];
  if (hour) facts.push({ label: t("board.hour"), value: hour });
  if (place) facts.push({ label: t("board.place"), value: place });
  return (
    <PageLayout
      summary={
        <>
          {wasPublished && <FigurePanel figure={String(followUp.read)} text={t(followUp.read === 1 ? "reading.person" : "reading.people")} />}
          {status !== "published" && (
            <Section level={2} title={t("board.notOnBoard")}>
              <StatusText {...announcementState(t, announcement, locale)} />
              <p>
                {announcement.withdrawnAt
                  ? t(wasPublished ? "board.withdrawn" : "board.withdrawn.never", { when: when(t, announcement.withdrawnAt, { today, timeZone }, locale) })
                  : audience.recipients > 0
                    ? t("board.unpublished", { families: families(t, audience.families) })
                    : t("board.unpublished.nobody")}
              </p>
            </Section>
          )}
          {wasPublished && <ArrivedPanel {...followUp} sentTo={t("arrived.peopleOf", { people: people(t, audience.recipients), families: families(t, audience.families) })} membersNotReached={audience.membersNotReached} />}
        </>
      }
      actions={<About announcement={announcement} onWithdraw={onWithdraw} />}
    >
      <Section level={2} title={t("board.read")}>
        <Facts facts={facts} />
        <p className="max-w-reading-max whitespace-pre-line wrap-anywhere">{announcement.text}</p>
        <AttachmentsList id={announcement.id} attachments={announcement.attachments} />
      </Section>
      {wasPublished && announcement.requestConfirmation && <Confirmations all={confirmations} />}
    </PageLayout>
  );
}

function About({ announcement, onWithdraw }: { announcement: Announcement; onWithdraw: () => void }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const today = useToday();
  const { timeZone } = useFrame().workspace.group;
  const { id, status, publishedAt, publishAt, reminderOn, reminderSentAt, date } = announcement;
  const by = personName(announcement.author);
  const withAuthor = (moment: string) => (by ? t("board.by", { when: moment, name: by }) : moment);
  const facts: Fact[] = [{ label: t("board.for"), value: whom(t, announcement, locale) }];
  if (publishedAt) facts.push({ label: t("board.published"), value: withAuthor(when(t, publishedAt, { today, timeZone }, locale)) });
  else if (publishAt) facts.push({ label: t("board.scheduled"), value: withAuthor(localMoment(publishAt, locale)) });
  else if (by) facts.push({ label: t("board.writtenBy"), value: by });
  if (status === "published") facts.push({ label: t("board.pinnedUntil"), value: shortDay(date, locale) });
  if (reminderSentAt) facts.push({ label: t("board.reminder"), value: t("board.reminder.sent", { when: when(t, reminderSentAt, { today, timeZone }, locale) }) });
  else if (reminderOn && status !== "withdrawn") facts.push({ label: t("board.reminder"), value: localMoment(`${reminderOn}T09:00`, locale) });
  if (!publishedAt && announcement.requestConfirmation) facts.push({ label: t("board.reading"), value: t("board.asks") });
  return (
    <Section level={2} title={t("board.announcement")}>
      <Facts size="lines" facts={facts} />
      {status !== "withdrawn" && (
        <>
          <Button asChild>
            <Link href={editAnnouncementHref(id)}>
              <Pencil aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
              {t("board.edit")}
            </Link>
          </Button>
          <Button onClick={onWithdraw}>{t(`board.withdraw.${status}`)}</Button>
        </>
      )}
    </Section>
  );
}

function WithdrawForm({ announcement, onDone, onOvertaken }: { announcement: Announcement; onDone: (text: string) => void; onOvertaken: () => void }) {
  const t = useTexts();
  const { id, title, status } = announcement;
  // It is not asked for once it is withdrawn.
  const from = status === "withdrawn" ? "published" : status;
  return (
    <DecisionForm
      title={t(`board.withdraw.title.${from}`, { title })}
      description={t(`board.withdraw.text.${from}`)}
      confirmLabel={t(`board.withdraw.${from}`)}
      onConfirm={() => unlessChanged(t, () => board.withdraw(id))}
      onDone={() => onDone(t(`board.withdraw.done.${from}`))}
      onOvertaken={onOvertaken}
    />
  );
}
