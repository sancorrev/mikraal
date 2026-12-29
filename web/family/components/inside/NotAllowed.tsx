"use client";

import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { ButtonLink, SquareLink } from "@/components/ui";
import { FootFeather, Title } from "./pieces";
import u from "./inside.module.css";
import s from "./blocks.module.css";

/** 27 · Something the account cannot do or see: who manages it, never why. */
export function NotAllowed({ title, help, back }: { title: string; help: string; back: string }) {
  const t = useT();
  return (
    <Screen
      gap={24}
      decoration={<FootFeather />}
      header={<SquareLink href={back} label={t("common.back")} />}
      offlineMessage="errors.offline"
      actions={<ButtonLink href="/familia" center>{t("health.goFamily")}</ButtonLink>}
    >
      <div className={s.heading}>
        <Title as="h1" size={44}>{title}</Title>
        <p className={u.help17}>{help}</p>
      </div>
    </Screen>
  );
}
