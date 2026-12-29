"use client";

import { numericDate } from "@/lib/dates";
import { Send } from "lucide-react";
import { FamilyFrame, FamilyView } from "../FamilyView";
import { useFrame } from "../frame/FrameContext";
import { useTexts } from "../Texts";
import { Card } from "../ui/card";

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
  const { name } = useFrame().workspace.group;
  const group = { group: name };
  const date = { date: deadline ? numericDate(deadline) : t("periods.preview.noDate") };
  return (
    <Card>
      <FamilyView icon={Send} title={t("periods.preview")}>
        <Message where={t("periods.preview.email")} title={t("periods.preview.email.subject", group)} text={t("periods.preview.email.text", { ...group, ...date })} />
        <Message where={t("periods.preview.push")} title={t("periods.preview.push.title", group)} text={t("periods.preview.push.text", date)} />
        <Message
          where={t("periods.preview.app")}
          title={t("periods.preview.app.title")}
          from={t("periods.preview.app.from", group)}
          text={message.trim() || t("periods.preview.noMessage")}
        />
      </FamilyView>
    </Card>
  );
}

function Message({ where, title, from, text }: { where: string; title: string; from?: string; text: string }) {
  return (
    <div className="flex flex-col gap-2 compact:gap-1">
      <h3 className="text-label text-ink-soft">{where}</h3>
      <FamilyFrame>
        <div className="flex flex-col gap-1">
          <p className="text-strong">{title}</p>
          {from && <p className="text-small">{from}</p>}
          <p className="whitespace-pre-line">{text}</p>
        </div>
      </FamilyFrame>
    </div>
  );
}
