"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Title } from "@/components/inside/pieces";
import { CopyFirst, Lines, PrivacyPage, Waiting } from "@/components/inside/privacy/pieces";
import { Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Button, ButtonLink, Notice, type IconName } from "@/components/ui";
import { todayIn } from "@/lib/activities/days";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { dayOnly, fullDay } from "@/lib/payments/describe";
import { privacyApi } from "@/lib/privacy/client";
import { erasureDay, requestTitle } from "@/lib/privacy/describe";
import { leavePlace } from "@/lib/privacy/places";
import type { RightsRequest, RightsRequestStatus } from "@/lib/privacy/types";
import a from "@/components/inside/activities/activities.module.css";

const SIGN: Record<RightsRequestStatus, { icon: IconName; text: MessageKey }> = {
  submitted: { icon: "clock", text: "request.waiting" }, accepted: { icon: "check", text: "request.accepted" }, rejected: { icon: "close", text: "request.rejected" },
  cancelled: { icon: "close", text: "request.cancelled" }, completed: { icon: "check", text: "request.completed" },
};

const load = async (id: string) => {
  const [requests, privacy] = await Promise.all([privacyApi.requests(), privacyApi.view()]);
  const request = requests.find((r) => r.id === id);
  // Not there any more either, once a deletion is finished: nothing of the person is left.
  if (!request) throw new ApiError("not-found", 404);
  return { request, person: privacy.people.find((p) => p.id === request.member.id) };
};

/** 47 · How a request goes, and taking it back while the group has not answered. */
export function Request({ id }: { id: string }) {
  const t = useT();
  const online = useOnline();
  const loaded = useLoaded(id, () => load(id), { watch: true });
  const { data, reload } = loaded;
  const busy = useRef(false);
  const [taking, setTaking] = useState(false);
  const [error, setError] = useState<MessageKey>();
  if (!data) return <PrivacyPage busy={loaded.loading}><Waiting loaded={loaded} messages={{ "not-found": "request.gone" }} /></PrivacyPage>;

  const { request: r, person } = data;
  const inGroup = person?.inGroup ?? false;
  const takeBack = async () => {
    if (busy.current) return;
    busy.current = true;
    setTaking(true);
    setError(undefined);
    try {
      await privacyApi.cancel(r.id);
    } catch (e) {
      setError(e instanceof ApiError && e.code === "rights-request-closed" ? "request.alreadyAnswered" : errorMessage(e));
    }
    reload();
    setTaking(false);
    busy.current = false;
  };
  const again = r.status === "rejected" && person?.canAsk && !person.openRequestId;
  const foot = r.status === "submitted" && r.canCancel ? (
    <>
      {error && <Notice>{t(error)}</Notice>}
      <Button kind={online ? "quiet" : "disabled"} center aria-busy={taking} onClick={() => void takeBack()}>{t(taking ? "common.busy" : "request.takeBack")}</Button>
    </>
  ) : again && <ButtonLink href={leavePlace(r.member)} center>{t("request.askAgain")}</ButtonLink>;
  return (
    <PrivacyPage title={requestTitle(t, r, inGroup)} sign={{ ...SIGN[r.status], text: t(SIGN[r.status].text) }} busy={loaded.loading} foot={foot || undefined}>
      <Staleness at={loaded.at} error={loaded.error} />
      {error && r.status !== "submitted" && <Notice>{t(error)}</Notice>}
      {r.status === "rejected" && r.reason && <section className={a.card}><Title as="h2" size={27}>{t("request.groupSays")}</Title><p className={a.said}>{r.reason}</p></section>}
      <Said request={r} inGroup={inGroup} />
      {r.status === "accepted" && r.kind === "erasure" && <CopyFirst />}
    </PrivacyPage>
  );
}

function Said({ request: r, inGroup }: { request: RightsRequest; inGroup: boolean }) {
  const t = useT();
  const locale = useLocale();
  const { isMe, name } = r.member;
  const say = (one: MessageKey, me: MessageKey, values: Record<string, string> = {}) => t(isMe ? me : one, { name, ...values });
  const erases = r.kind === "erasure";
  const lastDay = () => {
    if (!r.lastDay) return [];
    const past = r.lastDay < todayIn();
    const day = fullDay(locale, r.lastDay);
    return [{ icon: "calendar", text: past ? say("request.lastDayWas", "request.lastDayWasMe", { day }) : say("request.lastDay", "request.lastDayMe", { day }) } as const];
  };
  const keeps = { icon: "lock", text: say("request.keptAfter", "request.keptAfterMe") } as const;
  switch (r.status) {
    case "submitted":
      return (
        <Lines
          lines={[
            { icon: "person", text: r.submittedByMe ? t("request.sentByMe", { day: fullDay(locale, r.submittedAt) }) : t("request.sentByOther", { who: r.submittedByName ?? t("privacy.somebody"), day: fullDay(locale, r.submittedAt) }) },
            { icon: "clock", text: t("request.answerBy", { day: dayOnly(locale, r.answerBy) }) },
            { icon: "people", text: inGroup ? say("request.still", "request.stillMe") : t("request.stillOut") },
            ...(r.canCancel ? [] : [{ icon: "lock", text: t("request.notMine") } as const]),
          ]}
        />
      );
    case "accepted": {
      const from = erasureDay(r);
      return <Lines lines={[...lastDay(), erases && from ? { icon: "ban", text: say("request.erasing", "request.erasingMe", { day: fullDay(locale, from) }) } : keeps]} />;
    }
    case "completed":
      return <Lines lines={erases ? [{ icon: "ban", text: say("request.erased", "request.erasedMe") }, { icon: "lock", text: t("request.blocked") }] : [...lastDay(), keeps]} />;
    case "rejected":
      return r.resolvedAt ? <Lines lines={[{ icon: "person", text: t("request.answeredOn", { day: fullDay(locale, r.resolvedAt) }) }]} /> : null;
    case "cancelled":
      return <Lines lines={[{ icon: "again", text: t("request.takenBack", { day: fullDay(locale, r.resolvedAt ?? r.submittedAt) }) }]} />;
  }
}
