"use client";

import type { ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Title } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, Icon } from "@/components/ui";
import { WhatIsSent, type Sending } from "./WhatIsSent";
import s from "@/components/inside/blocks.module.css";

/** 28 · It did not arrive, or its answer did not. What was written is still here, and trying again sends the same one. */
export function Failed(props: Sending & { header: ReactNode; why: MessageKey; sending: boolean; onRetry: () => void }) {
  const t = useT();
  const online = useOnline();
  const { header, why, sending, onRetry, ...sent } = props;
  return (
    <Screen
      gap={28}
      header={header}
      offlineMessage="health.offline"
      actions={<Button kind={online ? "primary" : "disabled"} trailing="reload" aria-busy={sending} onClick={onRetry}>{sending ? t("common.busy") : t("health.failed.retry")}</Button>}
    >
      <Title as="h1" size={44} focusable>{t("health.failed")}</Title>
      <section role="alert" className={[s.block, s.lila].join(" ")}>
        <p className={[s.line, s.semibold].join(" ")}><Icon name="attention" /><span>{t(why)}</span></p>
        <p>{t("health.failed.help")}</p>
      </section>
      <WhatIsSent {...sent} />
    </Screen>
  );
}
