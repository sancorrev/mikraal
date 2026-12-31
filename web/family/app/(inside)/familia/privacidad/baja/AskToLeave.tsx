"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useInside } from "@/components/inside/InsideProvider";
import { Section, Title } from "@/components/inside/pieces";
import { Choose, CopyFirst, Lines, PrivacyForm } from "@/components/inside/privacy/pieces";
import { SentPage } from "@/components/inside/SentPage";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, Notice, type IconName } from "@/components/ui";
import { childrenApi } from "@/lib/children/client";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { shortName } from "@/lib/groups/names";
import { dayOnly } from "@/lib/payments/describe";
import { joinNames } from "@/lib/people";
import { privacyApi } from "@/lib/privacy/client";
import { answerDay, ruleOf, termOf } from "@/lib/privacy/describe";
import { PRIVACY } from "@/lib/privacy/places";
import type { Privacy, PrivacyPerson, RightsRequest, RightsRequestKind } from "@/lib/privacy/types";
import { SendId } from "@/lib/send-id";
import a from "@/components/inside/activities/activities.module.css";
import s from "@/components/inside/privacy/privacy.module.css";

/** Somebody else asked, or answered, meanwhile. */
const CHANGED = ["rights-request-open", "member-withdrawn", "missing-right", "not-found"];

/** The others who will see it. Only to say it: without an answer, it is not said. */
const othersOf = async (person: PrivacyPerson) => (person.isMe ? [] : (await childrenApi.record(person.id)).guardians.filter((g) => !g.isMe).map((g) => g.name));

/** 46 · The two things that can be asked for, side by side, and what each one means before sending it. Nothing is marked at the start. */
export function AskToLeave({ person, privacy }: { person: PrivacyPerson; privacy: Privacy }) {
  const t = useT();
  const locale = useLocale();
  const online = useOnline();
  const router = useRouter();
  const { group } = useInside();
  // Out already, or with the last day set: leaving is done, and only the deletion is left to ask for.
  const out = !person.inGroup || Boolean(person.lastDay);
  const [kind, setKind] = useState<RightsRequestKind | undefined>(out ? "erasure" : undefined);
  const { data: others = [] } = useLoaded(person.id, () => othersOf(person));
  const id = useRef(new SendId()).current;
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const [sent, setSent] = useState<RightsRequest>();
  const { isMe, name } = person;
  /** The sentence about them, or the one said to the holder. */
  const say = (one: MessageKey, me: MessageKey, values: Record<string, string> = {}) => t(isMe ? me : one, { name, ...values });

  const send = async () => {
    if (busy.current || !kind) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    try {
      setSent(await privacyApi.ask({ id: id.of([person.id, kind]), memberId: person.id, kind }));
    } catch (e) {
      setError(e instanceof ApiError && CHANGED.includes(e.code) ? "leave.changed" : errorMessage(e));
    }
    setSending(false);
    busy.current = false;
  };

  if (sent) {
    return (
      <SentPage
        who={isMe ? t("privacy.you") : name}
        title={t("leave.sent")}
        help={out ? t("leave.sentHelpOut") : say("leave.sentHelp", "leave.sentHelpMe")}
        points={[
          { icon: "clock", text: t("leave.sentAnswer", { day: dayOnly(locale, sent.answerBy) }) },
          { icon: "bell", text: t("leave.sentTold") },
          { icon: "again", text: t("leave.sentTakeBack") },
        ]}
        button={t("leave.backToData")}
        onButton={() => router.replace(PRIVACY)}
      />
    );
  }

  const erases = kind === "erasure";
  const term = (category: "profile" | "signatures" | "payments") => {
    const rule = ruleOf(privacy, category);
    return rule ? termOf(t, rule) : "";
  };
  const next: { icon: IconName; text: string }[] = [
    { icon: "clock", text: t("leave.afterAnswer", { day: dayOnly(locale, answerDay(privacy.answerWithinMonths)) }) },
    ...(out ? [] : [{ icon: "calendar", text: t(isMe ? "leave.afterLastDayMe" : "leave.afterLastDay") } as const]),
    ...(others.length > 0 ? [{ icon: "people", text: t(others.length === 1 ? "leave.afterOthersOne" : "leave.afterOthersMany", { names: joinNames(locale, others) }) } as const] : []),
    ...(erases ? [{ icon: "ban", text: t("leave.afterErased") } as const, { icon: "lock", text: t("leave.afterKept", { signatures: term("signatures"), payments: term("payments") }) } as const] : []),
  ];
  const label = !kind ? t("leave.choose") : out ? t("leave.sendOnlyErasure") : erases ? t("leave.sendErasure") : say("leave.sendWithdrawal", "leave.sendWithdrawalMe");
  return (
    <PrivacyForm
      back={{ href: PRIVACY, name: isMe ? t("privacy.you") : name }}
      foot={
        <>
          {!online && <Notice>{t("errors.offline")}</Notice>}
          {online && error && <Notice>{t(error)}</Notice>}
          <Button center kind={kind && online ? "primary" : "disabled"} aria-busy={sending} onClick={() => void send()}>{sending ? t("leave.sending") : label}</Button>
          {group && <p className={[s.small, s.centered].join(" ")}>{t("leave.to", { group: shortName(group.name) })}</p>}
        </>
      }
    >
      <Title as="h1" size={44}>{out ? say("leave.eraseTitle", "leave.eraseTitleMe") : t("leave.what")}</Title>
      {out ? <p>{whyOut()}</p> : (
        <Choose
          label={t("leave.whatLabel")}
          value={kind}
          onChange={(v) => !busy.current && setKind(v)}
          options={[
            { value: "withdrawal", title: t("leave.withdrawal"), help: say("leave.withdrawalHelp", "leave.withdrawalHelpMe", { term: term("profile") }) },
            { value: "erasure", title: t("leave.erasure"), help: say("leave.erasureHelp", "leave.erasureHelpMe") },
          ]}
        />
      )}
      {kind && <Section title={t("leave.after")}><Lines lines={next} /></Section>}
      {erases && <CopyFirst />}
    </PrivacyForm>
  );

  function whyOut() {
    if (!person.lastDay) return say("leave.already", "leave.alreadyMe");
    const day = dayOnly(locale, person.lastDay);
    return person.inGroup ? say("leave.untilDay", "leave.untilDayMe", { day }) : say("leave.since", "leave.sinceMe", { day });
  }
}
