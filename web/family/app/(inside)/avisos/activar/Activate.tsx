"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { CloseLink } from "@/components/inside/CloseLink";
import { useInside } from "@/components/inside/InsideProvider";
import { GroupMark, Section, Title } from "@/components/inside/pieces";
import { Loading } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { usePhone } from "@/components/inside/usePhone";
import { useLocale, useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, Icon, type IconName, Notice } from "@/components/ui";
import { shortName } from "@/lib/groups/names";
import { nowAsked, phone } from "@/lib/notifications";
import { wasGoing } from "@/lib/notifications/after-sending";
import { preferencesApi } from "@/lib/notifications/client";
import { arrivesByEmail, withoutEmail } from "@/lib/notifications/describe";
import { PREFERENCES } from "@/lib/notifications/places";
import type { Preference } from "@/lib/notifications/types";
import { NOTICES } from "@/lib/notices/places";
import { useStepNav } from "@/lib/step-nav";
import b from "@/components/inside/blocks.module.css";
import u from "@/components/inside/inside.module.css";
import w from "../como-te-avisamos/notifications.module.css";
import s from "./activate.module.css";

/** 34 · The question, or what the phone needs before it can be asked. */
export function Activate() {
  const nav = useStepNav();
  const { state, ...phoneNow } = usePhone();
  // Only to say the truth about the email. If it does not load, nothing is said of it.
  const { data: preferences, error } = useLoaded("preferences", preferencesApi.view);
  const after = wasGoing();
  const nothingToAsk = state === "on" || state === "no-key" || state === "unsupported";
  useEffect(() => nowAsked(), []);
  useEffect(() => {
    if (nothingToAsk) nav.replace(after ?? PREFERENCES);
  }, [nothingToAsk, nav, after]);
  if (!state || nothingToAsk || (!preferences && error === undefined)) return <main className={u.page}><Loading /></main>;
  const out = { after: after ?? "/inicio", preferences };
  if (state === "denied") return <Denied {...out} />;
  if (state === "iphone") return <Iphone {...out} />;
  return <Ask {...out} sent={after !== undefined} {...phoneNow} />;
}

interface Out {
  /** Where the person was going. */
  after: string;
  preferences?: readonly Preference[];
}

const Where = ({ children, text }: { children: ReactNode; text: string }) => <div className={w.where}>{children}<p className={w.whereText}>{text}</p></div>;
const Line = ({ icon, text }: { icon: IconName; text: string }) => <li className={b.line}><Icon name={icon} /><span>{text}</span></li>;

function Ask({ after, preferences, sent, turnOn, turning, error }: Out & { sent: boolean } & Pick<ReturnType<typeof usePhone>, "turnOn" | "turning" | "error">) {
  const t = useT();
  const online = useOnline();
  const nav = useStepNav();
  const { group } = useInside();
  const allByEmail = preferences && arrivesByEmail(preferences);
  const title = t("notifications.sampleTitle", { group: group ? shortName(group.name) : t("notifications.sampleGroup") });
  const text = t("notifications.sampleText");
  return (
    <Screen
      gap={24}
      offlineMessage="notifications.askOffline"
      header={<Where text={t(sent ? "notifications.sent" : "notices.title")}><CloseLink href={after} label="sign.close" /></Where>}
      actions={
        <>
          {online && error && <Notice>{t(error)}</Notice>}
          <Button kind={online ? "primary" : "disabled"} trailing="bell" aria-busy={turning} onClick={() => void turnOn()}>{turning ? t("common.busy") : t("notifications.activate")}</Button>
          <Button kind="quiet" center onClick={() => nav.land(after)}>{t("notifications.notNow")}</Button>
        </>
      }
    >
      <Title as="h1" size={44}>{t("notifications.ask")}</Title>
      <p className={s.text}>{t("notifications.askHelp")}</p>
      <div className={s.phone}>
        <div role="img" aria-label={t("notifications.sample", { title, text })} className={s.sample}>
          <GroupMark onLight />
          <p className={s.sampleTitle}>{title}</p>
          <p className={s.sampleText}>{text}</p>
        </div>
      </div>
      <ul className={b.lines}>
        <Line icon="eye" text={t("notifications.private")} />
        {allByEmail && <Line icon="mail" text={t("notifications.emailToo")} />}
      </ul>
    </Screen>
  );
}

function Steps({ steps }: { steps: readonly { title: ReactNode; help: ReactNode }[] }) {
  return (
    <ol className={s.steps}>
      {steps.map(({ title, help }, i) => (
        <li key={i} className={s.step}>
          <span aria-hidden="true" className={s.number}>{i + 1}</span>
          <span className={s.stepText}><span className={u.rowTitle}>{title}</span><span className={u.rowDetail}>{help}</span></span>
        </li>
      ))}
    </ol>
  );
}
const Inline = ({ name }: { name: IconName }) => <span className={s.inline}><Icon name={name} size={20} /></span>;

function Iphone({ after, preferences }: Out) {
  const t = useT();
  const nav = useStepNav();
  const allByEmail = preferences && arrivesByEmail(preferences);
  return (
    <Screen
      gap={28}
      offlineMessage="notifications.askOffline"
      header={<Where text={t("notifications.iphoneTop")}><CloseLink href={after} label="sign.close" /></Where>}
      actions={<Button kind="quiet" center onClick={() => nav.land(after)}>{t(allByEmail ? "notifications.onlyEmail" : "notifications.notNow")}</Button>}
    >
      <div className={w.heading}>
        <Title as="h1" size={44}>{t("notifications.iphoneTitle")}</Title>
        <p className={w.soft}>{t("notifications.iphoneHelp")}</p>
      </div>
      <Steps
        steps={[
          { title: <>{t("notifications.share")} <Inline name="share" /></>, help: t("notifications.shareHelp") },
          { title: t("notifications.add"), help: <>{t("notifications.addHelp")} <Inline name="addToHome" />. {t("notifications.addHelpMore")}</> },
          { title: t("notifications.open"), help: t("notifications.openHelp") },
        ]}
      />
      {allByEmail && <ul className={b.lines}><Line icon="mail" text={t("notifications.allByEmail")} /></ul>}
    </Screen>
  );
}

/** The browser does not let ask again. Coming back from the phone's settings with the permission, it is turned on. */
function Denied({ after, preferences }: Out) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const { account, onlyMe } = useInside();
  const turning = useRef(false);
  useEffect(() => {
    const back = async () => {
      if (document.visibilityState !== "visible" || turning.current) return;
      turning.current = true;
      if ((await phone.state(account.id)) === "off") await phone.turnOn(account.id).then(() => router.replace(PREFERENCES), () => undefined);
      turning.current = false;
    };
    const visible = () => void back().catch(() => undefined);
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [account.id, router]);
  const missing = preferences && withoutEmail(t, locale, preferences, onlyMe);
  return (
    <Screen
      gap={28}
      offlineMessage="errors.offline"
      header={<Where text={t("notifications.title")}><CloseLink href={PREFERENCES} back /></Where>}
      actions={<Button kind="quiet" center onClick={() => (after === "/inicio" ? router.push(NOTICES) : router.replace(after))}>{t(after === "/inicio" ? "notifications.back" : "notifications.goOn")}</Button>}
    >
      <Title as="h1" size={44}>{t("notifications.denied")}</Title>
      <section className={[b.block, b.lila].join(" ")}>
        {preferences ? (
          <>
            <p className={w.blockTitle}><Icon name="mail" /><span>{t(missing ? "notifications.deniedSome" : "notifications.deniedEmail")}</span></p>
            {missing && <p>{t("notifications.deniedSomeHelp", { list: missing })}</p>}
            <p>{t("notifications.inApp")}</p>
          </>
        ) : <p>{t("notifications.lookInApp")}</p>}
      </section>
      <Section title={t("notifications.ifYouWant")}>
        <p className={s.text}>{t("notifications.fromPhone")}</p>
        <Steps
          steps={[
            { title: t("notifications.settings"), help: t("notifications.settingsHelp") },
            { title: t("notifications.chooseApp"), help: t("notifications.chooseAppHelp") },
            { title: t("notifications.allow"), help: t("notifications.allowHelp") },
          ]}
        />
      </Section>
    </Screen>
  );
}
