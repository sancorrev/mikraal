"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { OpenFileNotices } from "@/components/inside/OpenFileNotices";
import { RowButton, RowIcon, Section, Tick } from "@/components/inside/pieces";
import { Staleness } from "@/components/inside/states";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, Icon, Notice } from "@/components/ui";
import { weekdayDate } from "@/lib/dates";
import { useOpenFile } from "@/lib/documents/useOpenFile";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { addToCalendar } from "@/lib/notices/calendar";
import { boardApi } from "@/lib/notices/client";
import { announcementDay, announcementTime, audience, fileText, momentText, needsConfirming } from "@/lib/notices/describe";
import type { FamilyAnnouncement } from "@/lib/notices/types";
import { Heading, NotRead, Reading, Text, useReading } from "../../Reading";
import b from "@/components/inside/blocks.module.css";
import u from "@/components/inside/inside.module.css";
import s from "../../notices.module.css";

const isPinned = (a: FamilyAnnouncement) => a.pinned;

/** 33 · An announcement of the board, with what it asks for at the end. */
export function AnnouncementDetail({ id }: { id: string }) {
  const loaded = useReading(id, boardApi, isPinned);
  const { data } = loaded;
  /** It changed between reading it and confirming it. */
  const [justChanged, setJustChanged] = useState(false);
  return (
    <Reading where="notices.board" busy={loaded.loading}>
      {data ? (
        <>
          <Staleness at={loaded.at} error={loaded.error} />
          <Content
            announcement={data}
            justChanged={justChanged}
            onConfirmed={(a) => {
              setJustChanged(false);
              loaded.replace(a);
            }}
            onChanged={(a) => {
              setJustChanged(true);
              loaded.replace(a);
            }}
            onGone={loaded.reload}
          />
        </>
      ) : <NotRead loaded={loaded} gone="notices.announcementGone" />}
    </Reading>
  );
}

function Content(props: { announcement: FamilyAnnouncement; justChanged: boolean; onConfirmed: (a: FamilyAnnouncement) => void; onChanged: (a: FamilyAnnouncement) => void; onGone: () => void }) {
  const { announcement: a, justChanged } = props;
  const t = useT();
  const locale = useLocale();
  const changed = justChanged || (a.confirmationRequested && a.changedSinceConfirmed);
  const top = useRef<HTMLParagraphElement>(null);
  return (
    <>
      {changed && (
        <section className={[b.block, b.lila].join(" ")}>
          <p ref={top} tabIndex={-1} className={[s.when, s.whenDay, s.changedTitle].join(" ")}><Icon name="attention" /><span>{t(justChanged ? "notices.changedNow" : "notices.changed")}</span></p>
          <p>{t(justChanged ? "notices.changedNowHelp" : "notices.changedHelp")}</p>
        </section>
      )}
      <Heading title={a.title} under={t("notices.published", { who: audience(t, locale, a), date: weekdayDate(locale, a.publishedAt, a.calendar.timeZone) })} />
      <When announcement={a} />
      <Text>{a.text}</Text>
      {a.attachments.length > 0 && <Attachments announcement={a} />}
      {needsConfirming(a) ? (
        <Confirm
          {...props}
          onChanged={(now) => {
            props.onChanged(now);
            requestAnimationFrame(() => {
              window.scrollTo(0, 0);
              top.current?.focus({ preventScroll: true });
            });
          }}
        />
      ) : a.confirmationRequested && a.confirmedAt ? (
        <div className={s.done} role="status">
          <Tick />
          <p className={u.grow}><span className={u.rowTitle}>{t("notices.confirmed")}</span><span className={u.rowDetail}>{momentText(t, locale, a.confirmedAt)}</span></p>
        </div>
      ) : null}
    </>
  );
}

function When({ announcement: { id, version, calendar } }: { announcement: FamilyAnnouncement }) {
  const t = useT();
  const locale = useLocale();
  const [given, setGiven] = useState(false);
  const rest = [announcementTime(t, locale, calendar), calendar.place].filter(Boolean);
  return (
    <section className={b.block}>
      <div className={s.when}>
        <Icon name="calendar" />
        <div className={s.whenText}>
          <p className={s.whenDay}>{announcementDay(locale, calendar)}</p>
          {rest.map((line) => <p key={line}>{line}</p>)}
        </div>
      </div>
      <Button
        kind="white"
        center
        icon="plus"
        onClick={() => {
          addToCalendar(id, version, calendar);
          setGiven(true);
        }}
      >
        {t("notices.addToCalendar")}
      </Button>
      <p role="status" className={given ? s.small : "visually-hidden"}>{given && t("notices.calendarReady")}</p>
    </section>
  );
}

function Attachments({ announcement: a }: { announcement: FamilyAnnouncement }) {
  const t = useT();
  const locale = useLocale();
  const { open, opening, ...result } = useOpenFile((fileId) => boardApi.link(a.id, fileId));
  return (
    <Section title={t("notices.attachments")}>
      <ul className={u.rows}>
        {a.attachments.map((f) => (
          <li key={f.id}>
            <RowButton plain={false} trailing="arrowDown" busy={opening === f.id} onClick={() => void open(f.id)} lead={<RowIcon name="document" />} title={f.name} detail={opening === f.id ? t("common.busy") : fileText(t, locale, f)} />
          </li>
        ))}
      </ul>
      <OpenFileNotices {...result} />
    </Section>
  );
}

/** At the end, after everything there is to read. What is confirmed is the version on screen. */
function Confirm({ announcement: a, onConfirmed, onChanged, onGone }: { announcement: FamilyAnnouncement; onConfirmed: (a: FamilyAnnouncement) => void; onChanged: (a: FamilyAnnouncement) => void; onGone: () => void }) {
  const t = useT();
  const online = useOnline();
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    try {
      onConfirmed(await boardApi.confirm(a.id, a.version));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      if (code === "announcement-changed") {
        // Nothing was confirmed: the new one has to be read.
        await boardApi.view(a.id).then(onChanged, (failed) => setError(errorMessage(failed)));
      } else if (code === "not-found" || code === "confirmation-not-requested") onGone();
      else setError(errorMessage(e));
    }
    setSending(false);
    busy.current = false;
  };
  return (
    <div className={s.asked}>
      <p>{t(a.changedSinceConfirmed ? "notices.otherText" : "notices.askedToConfirm")}</p>
      {!online ? <Notice>{t("notices.confirmOffline")}</Notice> : error && <Notice>{t(error)}</Notice>}
      <Button kind={online ? "primary" : "disabled"} trailing="check" aria-busy={sending} onClick={() => void confirm()}>{sending ? t("common.busy") : t("notices.confirm")}</Button>
    </div>
  );
}
