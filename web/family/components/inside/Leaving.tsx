"use client";

import type { ReactNode } from "react";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, Icon } from "@/components/ui";
import { FootFeather, Title } from "./pieces";
import u from "./inside.module.css";
import s from "./blocks.module.css";

/** 28 · «¿Sales sin enviarlo?»: nothing written is kept, and it says so before losing it. */
export function Leaving(props: { header: ReactNode; stays: string; why: string; onStay: () => void; onGo: () => void }) {
  const t = useT();
  return (
    <Screen
      gap={28}
      header={props.header}
      decoration={<FootFeather />}
      offlineMessage="inside.offlineShort"
      actions={
        <>
          <Button arrow onClick={props.onStay}>{t("leave.stay")}</Button>
          <Button kind="quiet" onClick={props.onGo}>{t("leave.go")}</Button>
        </>
      }
    >
      <Title as="h1" size={44} focusable>{t("leave.title")}</Title>
      <ul className={s.lines}>
        <li className={s.line}><Icon name="close" /><span>{t("leave.lost")}</span></li>
        <li className={s.line}><Icon name="check" /><span>{props.stays}</span></li>
      </ul>
      <p className={u.help17}>{props.why}</p>
    </Screen>
  );
}
