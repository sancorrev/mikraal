"use client";

import { fullDate } from "@/lib/dates";
import { Send } from "lucide-react";
import { useId } from "react";
import { useFrame } from "../frame/FrameContext";
import { useTexts, useTextsLocale } from "../Texts";

interface FamilyPreviewProps {
  deadline: string;
  message: string;
}

/**
 * What a family will get. The mail and the notification are the server's and do not carry the message: that is only read
 * in the app. The contract does not give their words, so these are a copy of them (see docs/decisiones-abiertas.md).
 */
export function FamilyPreview({ deadline, message }: FamilyPreviewProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const id = useId();
  const { name, timeZone } = useFrame().workspace.group;
  const group = { group: name };
  const date = { date: deadline ? fullDate(deadline, timeZone, locale) : t("periods.preview.noDate") };
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-card bg-brand-soft p-5 [--ink-soft:var(--ink)]">
      <h2 id={id} className="flex items-center gap-3 text-strong">
        <Send aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
        {t("periods.preview")}
      </h2>
      <Message where={t("periods.preview.email")} title={t("periods.preview.email.subject", group)} text={t("periods.preview.email.text", { ...group, ...date })} />
      <Message where={t("periods.preview.push")} title={t("periods.preview.push.title", group)} text={t("periods.preview.push.text", date)} />
      <Message
        where={t("periods.preview.app")}
        title={t("periods.preview.app.title")}
        from={t("periods.preview.app.from", group)}
        text={message.trim() || t("periods.preview.noMessage")}
      />
    </section>
  );
}

function Message({ where, title, from, text }: { where: string; title: string; from?: string; text: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-small">{where}</h3>
      <div className="flex flex-col gap-1 rounded-card bg-surface p-4 wrap-anywhere">
        <p className="text-strong">{title}</p>
        {from && <p className="text-small">{from}</p>}
        <p className="whitespace-pre-line">{text}</p>
      </div>
    </div>
  );
}
