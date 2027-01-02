"use client";

import { useState } from "react";
import { board } from "@/lib/communication";
import { clockIn, localMoment, whomIn } from "@/lib/communication/describe";
import { publicationGap, type PublicationGap } from "@/lib/communication/draft";
import type { AnnouncementDetail } from "@/lib/communication/types";
import { families, members, people } from "@/lib/counts";
import { ChoiceField } from "../ChoiceField";
import { useFrame } from "../frame/FrameContext";
import { Missing } from "../Missing";
import { DecisionForm } from "../review/DecisionForm";
import { ShortField } from "../ShortField";
import { useTexts, useTextsLocale } from "../Texts";
import { unlessChanged } from "./overtaken";

interface PublishFormProps extends Pick<AnnouncementDetail, "announcement" | "audience"> {
  /** `text` says what has been done. */
  onDone: (text: string) => void;
  onOvertaken: () => void;
}

/** Whom it will reach and what cannot be changed afterwards: it is said before. Now, or another day. */
export function PublishForm({ announcement, audience, onDone, onOvertaken }: PublishFormProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const planned = announcement.publishAt;
  const [when, setWhen] = useState<"now" | "later">(planned ? "later" : "now");
  const [day, setDay] = useState(planned?.slice(0, 10) ?? "");
  const [time, setTime] = useState(planned?.slice(11, 16) ?? "09:00");
  const [gap, setGap] = useState<PublicationGap>();
  const at = when === "later" ? { day, time } : undefined;
  const missing = gap && t(`board.publish.${gap}`);
  return (
    <DecisionForm
      title={t("board.publish.title", { title: announcement.title })}
      description={
        audience.recipients > 0
          ? t("board.publish.reach", { people: people(t, audience.recipients), families: families(t, audience.families), sections: whomIn(t, announcement, locale) })
          : t("board.publish.nobody")
      }
      confirmLabel={t(at ? "board.publish.later" : "board.publish.now")}
      onConfirm={() => {
        const found = publicationGap(announcement, clockIn(timeZone), at);
        setGap(found);
        if (found) return undefined;
        return unlessChanged(t, () => board.publish(announcement.id, announcement.version, at && `${at.day}T${at.time}`));
      }}
      onDone={() => onDone(at ? t("board.publish.done.later", { when: localMoment(`${at.day}T${at.time}`, locale) }) : t("board.publish.done.now"))}
      onOvertaken={onOvertaken}
    >
      <ChoiceField
        label={t("board.publish.when")}
        options={[{ id: "now", label: t("board.publish.when.now") }, { id: "later", label: t("board.publish.when.later") }]}
        value={when}
        onChange={(chosen) => {
          setWhen(chosen);
          setGap(undefined);
        }}
      />
      {at && (
        <div className="grid gap-4 tablet:grid-cols-2">
          <ShortField field="day" type="date" label={t("board.form.date")} value={day} missing={missing} onChange={(next) => (setDay(next), setGap(undefined))} />
          <ShortField field="time" type="time" label={t("board.publish.time")} value={time} missing={undefined} onChange={(next) => (setTime(next), setGap(undefined))} />
        </div>
      )}
      {!at && <Missing text={missing} />}
      <div className="flex flex-col gap-2 text-small text-ink-soft">
        <p>{t("board.publish.after")}</p>
        {audience.membersNotReached > 0 && <p>{t("comms.notReached", { members: members(t, audience.membersNotReached) })}</p>}
      </div>
    </DecisionForm>
  );
}
