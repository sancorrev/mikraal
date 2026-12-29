"use client";

import type { MessageKey } from "@mikraal/common/i18n";
import { SentPage } from "@/components/inside/SentPage";
import { useT } from "@/components/Locale";
import { sectionWords } from "@/lib/health/describe";
import type { Whose } from "@/lib/whose";

/** 28 · «Enviado». Nothing of what was written is here any more. */
export function Sent({ whose, button, onSee }: { whose: Whose; button: MessageKey; onSee: () => void }) {
  const t = useT();
  return (
    <SentPage
      who={whose.isMe ? t("health.ofMe") : t("health.of", { name: whose.name })}
      title={t("health.sent")}
      help={t("health.sent.help", { section: sectionWords(t, whose.section?.name).reviewer })}
      points={[
        { icon: "eye", text: t("health.sent.already") },
        { icon: "clock", text: t("health.sent.soon") },
      ]}
      button={t(button)}
      onButton={onSee}
    />
  );
}
