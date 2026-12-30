"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Bar, Facts } from "@/components/inside/activities/pieces";
import { useInside } from "@/components/inside/InsideProvider";
import { Title } from "@/components/inside/pieces";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, Notice } from "@/components/ui";
import { calendarLinkApi } from "@/lib/activities/client";
import { CALENDAR, CALENDAR_MONTH } from "@/lib/activities/places";
import { weekdayDate } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { hasAppleCalendar } from "@/lib/install";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";
import s from "../calendar.module.css";

const BACK = { href: CALENDAR, also: CALENDAR_MONTH, label: "calendar.back", back: true } as const;

/** 38 · A link to have the group's calendar in one's own. Its address is on this screen once, only in memory. */
export function MyCalendarLink() {
  const t = useT();
  const locale = useLocale();
  const online = useOnline();
  const { onlyMe } = useInside();
  const link = useLoaded("link", () => calendarLinkApi.view());
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState<MessageKey>();
  const [revoked, setRevoked] = useState(false);
  const [sending, setSending] = useState<"create" | "revoke">();
  const busy = useRef(false);
  const { data } = link;

  const run = async (what: "create" | "revoke", action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setSending(what);
    setError(undefined);
    setRevoked(false);
    try {
      await action();
      window.scrollTo(0, 0);
    } catch (e) {
      setError(errorMessage(e));
    }
    setSending(undefined);
    busy.current = false;
  };
  const create = () => run("create", async () => {
    const made = await calendarLinkApi.create();
    link.replace({ active: true, createdAt: made.createdAt });
    setUrl(made.url);
  });
  const revoke = () => run("revoke", async () => {
    await calendarLinkApi.revoke();
    link.replace({ active: false });
    setRevoked(true);
  });

  if (!data) {
    return (
      <Frame>
        {link.error === undefined || link.loading ? <Loading like="card" /> : <LoadFailed error={link.error} retry={link.reload} />}
      </Frame>
    );
  }
  if (url) return <Ready url={url} />;
  const button = (kind: "primary" | "quiet", what: "create" | "revoke", label: MessageKey) => (
    <Button kind={online ? kind : "disabled"} center={kind === "quiet"} trailing={kind === "primary" ? "link" : undefined} aria-busy={sending === what} onClick={() => void (what === "create" ? create() : revoke())}>
      {sending === what ? t("common.busy") : t(label)}
    </Button>
  );
  return (
    <Frame
      actions={
        <>
          {!online && <Notice>{t("errors.offline")}</Notice>}
          {error && <Notice>{t(error)}</Notice>}
          {button("primary", "create", data.active ? "calendar.linkAnother" : "calendar.linkCreate")}
          {data.active && button("quiet", "revoke", "calendar.linkRevoke")}
        </>
      }
    >
      <div className={a.block}>
        <Title as="h1" size={44}>{t("calendar.link")}</Title>
        <p className={s.said}>{t("calendar.linkIntro")}</p>
      </div>
      {revoked && <p role="status">{t("calendar.linkRevoked")}</p>}
      {data.active && data.createdAt && (
        <p className={a.card}>
          <span className={a.semibold}>{t("calendar.linkActive", { date: weekdayDate(locale, data.createdAt) })}</span>
          <span>{t("calendar.linkActiveHelp")}</span>
        </p>
      )}
      <Facts
        facts={[
          { icon: "calendar", text: t("calendar.linkCarries") },
          { icon: "hidden", text: t(onlyMe ? "calendar.linkNeverMe" : "calendar.linkNever") },
          { icon: "again", text: t("calendar.linkChanges") },
        ]}
      />
    </Frame>
  );
}

function Frame({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  const t = useT();
  return (
    <main className={u.page}>
      <div className={s.link}>
        <Bar {...BACK} name={t("calendar.title")} />
        {children}
      </div>
      {actions && <div className={a.foot}>{actions}</div>}
    </main>
  );
}

/** What each calendar calls it. `webcal:` is only opened by Apple's. */
function Ready({ url }: { url: string }) {
  const t = useT();
  const title = useRef<HTMLElement>(null);
  // The button that made it is gone: whoever uses the keyboard or a screen reader goes on from here.
  useEffect(() => title.current?.focus(), []);
  const apple = hasAppleCalendar();
  const ways: readonly (readonly [MessageKey, MessageKey])[] = [
    ["calendar.linkApple", apple ? "calendar.linkAppleHow" : "calendar.linkAppleElsewhere"],
    ["calendar.linkGoogle", "calendar.linkGoogleHow"],
    ["calendar.linkOutlook", "calendar.linkOutlookHow"],
  ];
  return (
    <Frame actions={apple && <OpenIt href={url.replace(/^https?:/, "webcal:")} />}>
      <Title as="h1" size={44} ref={title} focusable>{t("calendar.linkYours")}</Title>
      <div className={[a.card, a.lila].join(" ")}>
        <p className={a.semibold}>{t("calendar.linkOnce")}</p>
        <p>{t("calendar.linkPersonal")}</p>
        <p className={s.address}>{url}</p>
        <Copy url={url} />
      </div>
      <section className={a.block}>
        <Title as="h2" size={27}>{t("calendar.linkHow")}</Title>
        <ul className={s.ways}>
          {ways.map(([name, how]) => <li key={name}><p className={a.semibold}>{t(name)}</p><p>{t(how)}</p></li>)}
        </ul>
      </section>
    </Frame>
  );
}

function OpenIt({ href }: { href: string }) {
  const t = useT();
  return <Button arrow onClick={() => window.location.assign(href)}>{t("calendar.linkOpen")}</Button>;
}

function Copy({ url }: { url: string }) {
  const t = useT();
  const [state, setState] = useState<"copied" | "failed">();
  const copy = () => navigator.clipboard.writeText(url).then(() => setState("copied"), () => setState("failed"));
  return (
    <>
      <Button kind="white" trailing={state === "copied" ? "check" : "copy"} onClick={() => void copy().catch(() => setState("failed"))}>
        <span aria-live="polite">{t(state === "copied" ? "calendar.linkCopied" : "calendar.linkCopy")}</span>
      </Button>
      {state === "failed" && <Notice>{t("calendar.linkCopyFailed")}</Notice>}
    </>
  );
}
