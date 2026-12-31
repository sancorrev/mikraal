"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useInside } from "@/components/inside/InsideProvider";
import { Title } from "@/components/inside/pieces";
import { CopyFirst, Lines, PrivacyForm, Waiting } from "@/components/inside/privacy/pieces";
import { Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, ButtonLink, Icon, Notice } from "@/components/ui";
import { provider } from "@/lib/access";
import { errorMessage } from "@/lib/errors";
import { shortName } from "@/lib/groups/names";
import { joinNames } from "@/lib/people";
import { privacyApi } from "@/lib/privacy/client";
import { leftAlone, peopleText } from "@/lib/privacy/describe";
import { CONFIRM_DELETE, LEAVE, leavePlace, PRIVACY } from "@/lib/privacy/places";
import type { AccountDeletionPreview } from "@/lib/privacy/types";
import a from "@/components/inside/activities/activities.module.css";
import s from "@/components/inside/privacy/privacy.module.css";

/** 48 · First what goes and what stays, and whom it leaves without anybody. It never says no. */
export function DeleteAccount() {
  const t = useT();
  const online = useOnline();
  const { group } = useInside();
  const loaded = useLoaded("deletion", privacyApi.whatDeletingMeans);
  const { data } = loaded;
  const busy = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const goOn = async () => {
    if (busy.current) return;
    busy.current = true;
    setLeaving(true);
    setError(undefined);
    try {
      // The browser leaves for the provider's page, and comes back to confirm it.
      await provider.start("sign-in-again", CONFIRM_DELETE);
    } catch (e) {
      setError(errorMessage(e));
      setLeaving(false);
      busy.current = false;
    }
  };
  return (
    <PrivacyForm
      back={{ href: PRIVACY, label: "privacy.back", arrow: true, name: t("privacy.title") }}
      busy={loaded.loading}
      foot={data && (
        <>
          {error && <Notice>{t(error)}</Notice>}
          <Button arrow kind={online ? "primary" : "disabled"} aria-busy={leaving} onClick={() => void goOn()}>{t(leaving ? "common.busy" : "delete.continue")}</Button>
          <p className={s.small}>{t("delete.signInAgain")}</p>
        </>
      )}
    >
      <Title as="h1" size={44}>{t("privacy.delete")}</Title>
      <p>{t("delete.intro")}</p>
      {!data ? <Waiting loaded={loaded} titled /> : (
        <>
          <Staleness at={loaded.at} error={loaded.error} />
          <Alone preview={data} groupId={group?.id} />
          {data.groups.filter((g) => g.onlyCoordinator).map((g) => (
            <section key={g.groupId} className={[a.card, a.lila].join(" ")}>
              <div className={a.fact}><Icon name="attention" /><Title as="h2" size={27}>{t("delete.coordinator", { group: shortName(g.groupName) })}</Title></div>
              <p>{t("delete.coordinatorHelp")}</p>
            </section>
          ))}
          <WhatHappens preview={data} />
          {group && <CopyFirst />}
        </>
      )}
    </PrivacyForm>
  );
}

function Alone({ preview, groupId }: { preview: AccountDeletionPreview; groupId?: string }) {
  const t = useT();
  const locale = useLocale();
  const alone = leftAlone(preview);
  if (alone.length === 0) return null;
  const name = joinNames(locale, alone.map((p) => p.name));
  // Asking is for the group being looked at.
  const here = alone.filter((p) => p.groupId === groupId);
  return (
    <section className={[a.card, a.lila].join(" ")}>
      <div className={a.fact}><Icon name="attention" /><Title as="h2" size={27}>{t("delete.alone", { name })}</Title></div>
      <p>{t(alone.length === 1 ? "delete.aloneHelpOne" : "delete.aloneHelpMany", { name })}</p>
      {here.length === 0 ? <p>{t("delete.aloneOther")}</p> : (
        <ButtonLink href={here.length === 1 ? leavePlace(here[0]!) : LEAVE} kind="white" arrow>{here.length === 1 ? t("delete.askLeave", { name: here[0]!.name }) : t("delete.askLeaveSeveral")}</ButtonLink>
      )}
    </section>
  );
}

function WhatHappens({ preview: { groups } }: { preview: AccountDeletionPreview }) {
  const t = useT();
  const locale = useLocale();
  const several = groups.length > 1;
  const staying = groups.flatMap((g) => g.people).filter((p) => p.inGroup);
  const others = staying.filter((p) => !p.isMe);
  const stay = several ? t("delete.stayAll") : staying.length === 0 ? undefined : others.length === 0 ? t("delete.stayMe")
    : t(others.length < staying.length ? "delete.stayMeToo" : staying.length === 1 ? "delete.stayOne" : "delete.stayMany", { names: joinNames(locale, others.map((p) => p.name)) });
  return (
    <>
      {several && (
        <section className={a.block}>
          <Title as="h2" size={27}>{t("delete.groups", { count: groups.length })}</Title>
          {groups.map((g) => (
            <div key={g.groupId} className={s.group}>
              <p className={a.semibold}>{shortName(g.groupName)}</p>
              {g.people.length > 0 && <p className={s.small}>{peopleText(t, locale, g.people)}</p>}
            </div>
          ))}
        </section>
      )}
      <Lines
        lines={[
          { icon: "signOut", text: t("delete.signOut") },
          ...(stay ? [{ icon: "people", text: stay } as const] : []),
          { icon: "bell", text: t("delete.notices") },
          { icon: "again", text: t(groups.length > 0 ? "delete.again" : "delete.againNoGroup") },
        ]}
      />
    </>
  );
}
