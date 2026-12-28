"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Title } from "@/components/inside/pieces";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, ButtonLink, Feather, Icon, Notice, SquareLink } from "@/components/ui";
import { deliveriesApi, documentsApi } from "@/lib/documents/client";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import u from "@/components/inside/inside.module.css";
import s from "../../../../family.module.css";

/** «Retirar el envío» asks first, with the form of the approved confirmation of 22. */
export function Withdraw({ memberId, typeId }: { memberId: string; typeId: string }) {
  const t = useT();
  const router = useRouter();
  const online = useOnline();
  const back = `/familia/${memberId}/documentos/${typeId}`;
  const { data, error: failed, loading, reload } = useLoaded(`${memberId}/${typeId}`, () => documentsApi.detail(memberId, typeId));
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const request = data?.document.openRequest;
  // Nothing in review: it was resolved or withdrawn elsewhere, and its screen says so.
  const nothing = Boolean(data && !request);
  useEffect(() => {
    if (nothing) router.replace(back);
  }, [nothing, router, back]);

  const withdraw = async () => {
    if (busy.current || !request) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    try {
      // Repeating it on one already withdrawn answers the same.
      await deliveriesApi.withdraw(request.id);
      router.replace(back);
    } catch (e) {
      setError(e instanceof ApiError && e.code === "change-request-already-resolved" ? "document.alreadyResolved" : errorMessage(e));
      setSending(false);
      busy.current = false;
    }
  };

  if (!request) {
    return (
      <main className={u.page}>
        <div className={[u.margin, s.page].join(" ")}><SquareLink href={back} label={t("common.back")} /></div>
        {failed !== undefined && !loading ? <LoadFailed error={failed} retry={reload} messages={{ "not-found": "document.notFound" }} /> : <Loading />}
      </main>
    );
  }
  return (
    <Screen
      gap={28}
      offlineMessage="errors.offline"
      decoration={<Feather className={s.withdrawFeather} color="var(--color-lila)" />}
      header={<SquareLink href={back} label={t("common.back")} />}
      actions={
        <>
          {error && <Notice>{t(error)}</Notice>}
          <Button arrow kind={online ? "primary" : "disabled"} aria-busy={sending} onClick={() => void withdraw()}>{sending ? t("common.busy") : t("document.withdraw")}</Button>
          <ButtonLink href={back} kind="quiet">{t("document.withdrawBack")}</ButtonLink>
        </>
      }
    >
      <Title as="h1" size={44}>{t("document.withdrawTitle")}</Title>
      <ul className={s.consequences}>
        <li className={s.consequence}><Icon name="close" /><span>{t("document.withdrawStops")}</span></li>
        <li className={s.consequence}><Icon name="check" /><span>{t("document.withdrawAgain")}</span></li>
        {data?.current && <li className={s.consequence}><Icon name="check" /><span>{t("document.withdrawKeeps")}</span></li>}
      </ul>
    </Screen>
  );
}
