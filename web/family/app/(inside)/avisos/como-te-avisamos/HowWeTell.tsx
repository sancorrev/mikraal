"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { CloseLink } from "@/components/inside/CloseLink";
import { useInside } from "@/components/inside/InsideProvider";
import { Tick, Title } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { usePhone } from "@/components/inside/usePhone";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, ButtonLink, Icon, type IconName, Notice } from "@/components/ui";
import { NOTICES } from "@/lib/notices/places";
import { preferencesApi } from "@/lib/notifications/client";
import { lostWithoutPush, withoutEmail } from "@/lib/notifications/describe";
import { ACTIVATE } from "@/lib/notifications/places";
import type { Preference } from "@/lib/notifications/types";
import { Matrix } from "./Matrix";
import b from "@/components/inside/blocks.module.css";
import u from "@/components/inside/inside.module.css";
import s from "./notifications.module.css";

/** 34 · «Cómo te avisamos»: of the account, the same in all its groups. */
export function HowWeTell() {
  const t = useT();
  const { onlyMe } = useInside();
  const online = useOnline();
  const loaded = useLoaded("preferences", preferencesApi.view, { watch: true });
  const { data } = loaded;
  return (
    <main className={u.page} aria-busy={loaded.loading}>
      <div className={[u.margin, s.page].join(" ")}>
        <div className={s.where}><CloseLink href={NOTICES} back /></div>
        <div className={s.heading}>
          <Title as="h1" size={44}>{t("notifications.title")}</Title>
          <p className={s.soft}>{t("notifications.intro")}</p>
        </div>
        {data ? (
          <>
            <Staleness at={loaded.at} error={loaded.error} />
            <ThisPhone preferences={data} />
            {!online && <Notice>{t("notifications.offline")}</Notice>}
            <Matrix preferences={data} onlyMe={onlyMe} online={online} onSaved={loaded.replace} onFailed={loaded.reload} />
            <p className={s.help}>{t(onlyMe ? "notifications.quietMe" : "notifications.quiet")}</p>
          </>
        ) : loaded.error === undefined || loaded.loading ? <Loading /> : <LoadFailed error={loaded.error} retry={loaded.reload} />}
      </div>
    </main>
  );
}

function Block({ icon, title, children }: { icon: IconName; title: MessageKey; children: ReactNode }) {
  const t = useT();
  return (
    <section className={[b.block, b.lila].join(" ")}>
      <h2 className={s.blockTitle}><Icon name={icon} /><span>{t(title)}</span></h2>
      {children}
    </section>
  );
}

/** What this phone does and, without it, what really arrives by email: never that it arrives if the person took it off. */
function ThisPhone({ preferences }: { preferences: readonly Preference[] }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const { onlyMe } = useInside();
  const { state, turnOn, turning, error } = usePhone();
  if (!state) return null;
  if (state === "on") return <p className={s.on} role="status"><Tick /><span>{t("notifications.on")}</span></p>;
  if (state === "no-key") {
    const lost = lostWithoutPush(t, locale, preferences, onlyMe);
    return (
      <Block icon="mail" title="notifications.noKey">
        <p>{t("notifications.noKeyHelp")}</p>
        {lost && <p>{t("notifications.noKeySilent", { list: lost })}</p>}
      </Block>
    );
  }
  const missing = withoutEmail(t, locale, preferences, onlyMe);
  const email = <p>{!missing ? t("notifications.byEmail") : t(state === "unsupported" ? "notifications.withoutEmailHere" : "notifications.withoutEmail", { list: missing })}</p>;
  if (state === "unsupported") return <Block icon="bell" title="notifications.unsupported">{email}</Block>;
  if (state !== "off") {
    return (
      <Block icon="bell" title={state === "iphone" ? "notifications.iphone" : "notifications.denied"}>
        {email}
        <ButtonLink href={ACTIVATE} arrow>{t("notifications.how")}</ButtonLink>
      </Block>
    );
  }
  return (
    <Block icon="bell" title="notifications.off">
      {email}
      {error && <Notice>{t(error)}</Notice>}
      <Button aria-busy={turning} onClick={() => void turnOn().then((left) => left === "denied" && router.push(ACTIVATE))}>
        {turning ? t("common.busy") : t("notifications.activate")}
      </Button>
    </Block>
  );
}
