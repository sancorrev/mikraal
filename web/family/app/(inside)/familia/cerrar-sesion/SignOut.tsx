"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { OptionGroup } from "@/components/controls";
import { CloseLink } from "@/components/inside/CloseLink";
import { Title } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, Icon, Notice } from "@/components/ui";
import { access } from "@/lib/access";
import { errorMessage } from "@/lib/errors";
import u from "@/components/inside/inside.module.css";
import s from "../family.module.css";

type Where = "here" | "everywhere";

const WHERE = {
  here: { title: "signOut.here", help: "signOut.hereHelp", button: "signOut.closeHere", close: access.signOut },
  everywhere: { title: "signOut.everywhere", help: "signOut.everywhereHelp", button: "signOut.closeAll", close: access.signOutEverywhere },
} as const satisfies Record<Where, { title: MessageKey; help: MessageKey; button: MessageKey; close: () => Promise<void> }>;
const OPTIONS: readonly Where[] = ["here", "everywhere"];

/**
 * 21 · Where to close the session. The page is loaded again at the end, so nothing stays in memory; and if the browser
 * keeps this page to go back to it, it is loaded again too.
 */
export function SignOut() {
  const t = useT();
  const online = useOnline();
  const [where, setWhere] = useState<Where>("here");
  const busy = useRef(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const close = async () => {
    if (busy.current) return;
    busy.current = true;
    setClosing(true);
    setError(undefined);
    try {
      await WHERE[where].close();
      window.addEventListener("pageshow", (e) => e.persisted && location.reload());
      location.replace("/");
    } catch (e) {
      setError(errorMessage(e));
      setClosing(false);
      busy.current = false;
    }
  };
  return (
    <Screen
      offlineMessage="errors.offline"
      header={<CloseLink href="/familia" back />}
      actions={
        <>
          {online && error && <Notice>{t(error)}</Notice>}
          <Button kind={online ? "primary" : "disabled"} trailing="signOut" aria-busy={closing} onClick={() => void close()}>
            {closing ? t("common.busy") : t(WHERE[where].button)}
          </Button>
        </>
      }
    >
      <Title as="h1" size={44}>{t("signOut.title")}</Title>
      <OptionGroup
        label={t("signOut.where")}
        className={s.bigOptions}
        optionClassName={s.bigOption}
        value={where}
        onChange={(v) => !busy.current && setWhere(v)}
        options={OPTIONS.map((value) => ({
          value,
          label: (
            <>
              <span aria-hidden="true" className={s.dot}>{value === where && <Icon name="check" size={18} />}</span>
              <span>
                <Title as="span" size={27}>{t(WHERE[value].title)}</Title>
                <span className={s.optionHelp}>{t(WHERE[value].help)}</span>
              </span>
            </>
          ),
        }))}
      />
      <p className={u.help}>{t("signOut.erased")}</p>
    </Screen>
  );
}
