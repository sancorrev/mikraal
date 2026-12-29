"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Switch } from "@/components/controls";
import { CloseLink } from "@/components/inside/CloseLink";
import { useInside } from "@/components/inside/InsideProvider";
import { Title } from "@/components/inside/pieces";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, Notice } from "@/components/ui";
import type { Right } from "@/lib/children/types";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { ACTING, rightsToSend } from "@/lib/me/acting";
import { ownRecordApi } from "@/lib/me/client";
import { ME, type Authorization } from "@/lib/me/types";
import { fullName } from "@/lib/people";
import { useStepNav } from "@/lib/step-nav";
import u from "@/components/inside/inside.module.css";
import s from "../../../family.module.css";

/** 16 · What somebody can do on behalf of the person, decided only by them. */
export function WhatTheyCanDo({ personId }: { personId: string }) {
  const t = useT();
  const { group, onlyMe } = useInside();
  const { data, at, error, loading, reload } = useLoaded(`${group?.id}/${personId}`, async () => (await ownRecordApi.view())?.authorizations.find((a) => a.personId === personId));
  const back = onlyMe ? "/familia" : `/familia/${ME}`;
  if (data) return <Decide key={at} authorization={data} back={back} />;
  return (
    <main className={u.page}>
      <div className={[u.margin, s.page].join(" ")}>
        <CloseLink href={back} />
        {at !== undefined && <p>{t("acting.notFound")}</p>}
      </div>
      {at === undefined && (error === undefined || loading ? <Loading /> : <LoadFailed error={error} retry={reload} />)}
    </main>
  );
}

function Decide({ authorization: a, back }: { authorization: Authorization; back: string }) {
  const t = useT();
  const nav = useStepNav();
  const online = useOnline();
  const [chosen, setChosen] = useState<readonly Right[]>(a.rights);
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    try {
      await ownRecordApi.authorize(a.personId, rightsToSend(a.rights, chosen));
      nav.leave(back);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? "acting.notFound" : errorMessage(e));
      setSending(false);
      busy.current = false;
    }
  };
  return (
    <Screen
      offlineMessage="acting.offline"
      header={
        <>
          <CloseLink href={back} />
          <p className={s.topName}>{fullName(a)}</p>
        </>
      }
      actions={
        <>
          {online && error && <Notice>{t(error)}</Notice>}
          <Button center kind={online ? "primary" : "disabled"} aria-busy={sending} onClick={() => void confirm()}>{sending ? t("common.busy") : t("acting.confirm")}</Button>
        </>
      }
    >
      <Title as="h1" size={44}>{t("acting.title", { name: a.name })}</Title>
      <div className={s.switches}>
        {ACTING.map(({ right, title }) => (
          <Switch
            key={right}
            title={t(title)}
            checked={chosen.includes(right)}
            disabled={sending}
            onChange={(on) => setChosen((now) => (on ? [...now, right] : now.filter((r) => r !== right)))}
          />
        ))}
      </div>
      <p className={u.help}>{t("acting.help")}</p>
    </Screen>
  );
}
