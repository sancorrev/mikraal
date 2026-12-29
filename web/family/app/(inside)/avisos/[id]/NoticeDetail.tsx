"use client";

import { Staleness } from "@/components/inside/states";
import { useLocale, useT } from "@/components/Locale";
import { noticesApi } from "@/lib/notices/client";
import { momentText } from "@/lib/notices/describe";
import { fullName } from "@/lib/people";
import { Heading, NotRead, Reading, Text, useReading } from "../Reading";
import s from "../notices.module.css";

const always = () => true;

/** 33 · A notice of a section. */
export function NoticeDetail({ id }: { id: string }) {
  const t = useT();
  const locale = useLocale();
  const loaded = useReading(id, noticesApi, always);
  const { data: notice } = loaded;
  return (
    <Reading where="notices.notice" busy={loaded.loading}>
      {notice ? (
        <>
          <Staleness at={loaded.at} error={loaded.error} />
          <Heading title={notice.section.name} under={[notice.sender && fullName(notice.sender), momentText(t, locale, notice.sentAt)].filter(Boolean).join(" · ")} />
          <Text>{notice.text}</Text>
          <p className={s.soft}>{t(notice.members.every((m) => m.isMe) ? "notices.noReplyMe" : "notices.noReply")}</p>
        </>
      ) : <NotRead loaded={loaded} gone="notices.gone" />}
    </Reading>
  );
}
