"use client";

import { useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useT } from "@/components/Locale";
import { Button, Notice } from "@/components/ui";
import { access } from "@/lib/access";
import { errorMessage } from "@/lib/errors";

/** The two ways to close the session, until its own screen (21) is built. The page is loaded again so nothing stays in memory. */
export function SignOut() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const close = async (how: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await how();
      location.replace("/");
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };
  return (
    <>
      {error && <Notice>{t(error)}</Notice>}
      <Button kind="quiet" aria-busy={busy} onClick={() => close(access.signOut)}>{t("signOut.here")}</Button>
      <Button kind="quiet" aria-busy={busy} onClick={() => close(access.signOutEverywhere)}>{t("signOut.everywhere")}</Button>
    </>
  );
}
