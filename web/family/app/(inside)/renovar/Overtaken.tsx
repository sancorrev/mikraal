"use client";

import { useEffect, useRef } from "react";
import { Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, Notice } from "@/components/ui";
import { namesOf, saysText, whenText } from "@/lib/renewal/describe";
import type { Overtaken as Said } from "@/lib/renewal/save";
import type { RenewalStepName } from "@/lib/renewal/types";
import { useRenewal } from "./RenewalProvider";
import { StepTop } from "./StepScreen";
import type { Saving } from "./useSaving";
import b from "@/components/inside/blocks.module.css";
import s from "./renewal.module.css";

/** 32 · Somebody else answered the same step meanwhile. Nothing of theirs is touched until the person says so. */
export function Overtaken({ step, saving }: { step: RenewalStepName | "summary"; saving: Saving }) {
  const t = useT();
  const locale = useLocale();
  const online = useOnline();
  const { renewal } = useRenewal();
  const { overtaken, sending, problem, send, setOvertaken, onTo } = saving;
  const title = useRef<HTMLElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus();
  }, []);
  const { name } = overtaken[0]!.by;
  const says = new Map<string, Said[]>();
  for (const o of overtaken) {
    // Of whom is in the sentence itself only when it is about who continues, so there they are told apart.
    const key = saysText(t, locale, o.answer, o.now, step === "decision" ? [] : [o.now]);
    says.set(key, [...(says.get(key) ?? []), o]);
  }
  const mine = () => {
    const again = overtaken.map(({ now, answer }) => ({ member: now, answer }));
    void send(again);
  };
  return (
    <Screen
      gap={28}
      offlineMessage="renewal.offline"
      header={<StepTop step={step} />}
      actions={
        <>
          {problem && <Notice>{problem}</Notice>}
          <Button
            arrow
            onClick={() => {
              setOvertaken([]);
              onTo(renewal.members);
            }}
          >
            {t("renewal.overtaken.keep", { name })}
          </Button>
          <Button kind={online ? "quiet" : "disabled"} arrow aria-busy={sending} onClick={mine}>{t(sending ? "common.busy" : "renewal.overtaken.mine")}</Button>
        </>
      }
    >
      <Title as="h1" size={44} ref={title} focusable>{t("renewal.overtaken", { name })}</Title>
      <section className={b.block}>
        <p className={s.round}>{t("renewal.overtaken.said", { name })}</p>
        {[...says.values()].map((of) => {
          const members = of.map((o) => o.now);
          return (
            <div key={of[0]!.now.member.id} className={b.closer}>
              <Title as="p" size={27}>{saysText(t, locale, of[0]!.answer, of[0]!.now, members)}</Title>
              <p className={[b.small, b.soft].join(" ")}>{t("renewal.overtaken.when", { names: namesOf(locale, members), when: whenText(t, locale, of[0]!.by.at) })}</p>
            </div>
          );
        })}
      </section>
      <p className={s.text}>{t("renewal.overtaken.help")}</p>
    </Screen>
  );
}
