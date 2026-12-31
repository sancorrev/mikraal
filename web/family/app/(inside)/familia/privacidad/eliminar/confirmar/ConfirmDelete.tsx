"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useInside } from "@/components/inside/InsideProvider";
import { Highlighted, Title } from "@/components/inside/pieces";
import { PrivacyForm } from "@/components/inside/privacy/pieces";
import { useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, ButtonLink, Notice } from "@/components/ui";
import { access, provider } from "@/lib/access";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { CONFIRM_DELETE, DELETE, DELETED } from "@/lib/privacy/places";
import a from "@/components/inside/activities/activities.module.css";

/** 48 · Back from the provider. It says which account it is: somebody else could have signed in. */
export function ConfirmDelete() {
  const t = useT();
  const online = useOnline();
  const { email } = useInside();
  const busy = useRef(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<MessageKey>();
  /** The server only accepts it from whoever has just signed in. */
  const [again, setAgain] = useState(false);
  const act = async () => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setError(undefined);
    try {
      if (again) return await provider.start("sign-in-again", CONFIRM_DELETE);
      await access.deleteAccount();
      // Loaded anew, so nothing of the account stays in memory nor behind the browser's «back».
      window.addEventListener("pageshow", (e) => e.persisted && location.reload());
      return location.replace(DELETED);
    } catch (e) {
      const old = e instanceof ApiError && e.code === "sign-in-again-required";
      if (old) setAgain(true);
      setError(old ? "delete.tooLong" : errorMessage(e));
    }
    setWorking(false);
    busy.current = false;
  };
  return (
    <PrivacyForm
      back={{ href: DELETE, label: "delete.back", name: t("privacy.delete") }}
      foot={
        <>
          {!online && <Notice>{t("errors.offline")}</Notice>}
          {online && error && <Notice>{t(error)}</Notice>}
          <Button center kind={online ? "primary" : "disabled"} aria-busy={working} onClick={() => void act()}>
            {t(working ? (again ? "common.busy" : "delete.doing") : again ? "delete.enterAgain" : "delete.do")}
          </Button>
          <ButtonLink href="/familia" kind="quiet" center>{t("delete.keep")}</ButtonLink>
        </>
      }
    >
      <Title as="h1" size={44}>{t("delete.sure")}</Title>
      <p><Highlighted text={t("delete.which")} value={email} placeholder="{email}" /></p>
      <p className={a.semibold}>{t("delete.noUndo")}</p>
    </PrivacyForm>
  );
}
