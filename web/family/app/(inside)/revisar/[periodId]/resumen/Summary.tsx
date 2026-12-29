"use client";

import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Title } from "@/components/inside/pieces";
import { reviewPlace, useReview } from "@/components/inside/ReviewProvider";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, Notice, SquareLink } from "@/components/ui";
import { weekdayDate } from "@/lib/dates";
import { ApiError } from "@/lib/http";
import { joinNames } from "@/lib/people";
import { SendId } from "@/lib/send-id";
import { useStepNav } from "@/lib/step-nav";
import { updatePeriodsApi } from "@/lib/update-periods/client";
import { isOnlyMe } from "@/lib/update-periods/describe";
import { confirmationsOf, toAnswer } from "@/lib/update-periods/review";
import { EveryAnswer } from "../AnswerLines";
import { Waiting } from "../usePeriod";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";

/** Answers that mean the review is not as it was: it is opened again, and it says what there is. */
const MOVED = ["update-already-confirmed", "update-period-closed", "not-found", "missing-right"];

/** 31 · «¿Está todo bien?», before sending it. */
export function Summary({ periodId }: { periodId: string }) {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const online = useOnline();
  const back = reviewPlace(periodId);
  const { answers, answer } = useReview(periodId);
  const loaded = useLoaded(periodId, () => updatePeriodsApi.open(periodId));
  const busy = useRef(false);
  const id = useRef(new SendId());
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<MessageKey>();
  const [notOpened, setNotOpened] = useState(false);
  const members = loaded.data ? toAnswer(loaded.data) : [];
  const confirmations = confirmationsOf(members, answers);
  // Opened with its address, or somebody else answered: there is nothing here to send.
  const nothing = !loaded.loading && loaded.error === undefined && !confirmations;
  const { land } = nav;
  useEffect(() => {
    if (nothing) land(back);
  }, [nothing, land, back]);

  const send = async () => {
    if (busy.current || !confirmations) return;
    busy.current = true;
    setSending(true);
    setProblem(undefined);
    try {
      await updatePeriodsApi.confirm(periodId, { id: id.current.of(confirmations), confirmations });
      nav.land(back);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "server";
      if (MOVED.includes(code)) return nav.land(back);
      busy.current = false;
      setSending(false);
      setNotOpened(code === "health-record-not-opened");
      setProblem(code === "health-record-not-opened" ? "review.notOpened" : code === "offline" ? "review.failed.offline" : "review.failed.server");
    }
  };
  /** The server has no trace of having opened it: each one is opened again. */
  const openAgain = () => {
    answer(members.map((m) => m.member.id), "health", undefined);
    nav.land(back);
  };

  if (!loaded.data || !confirmations) return <Waiting back={back} loaded={loaded} />;
  return (
    <Screen
      gap={28}
      offlineMessage="review.offline"
      header={<><SquareLink href={back} label={t("common.back")} /><p className={b.who}>{t("home.until", { date: weekdayDate(locale, loaded.data.deadline) })}</p></>}
      actions={
        <>
          {problem && <Notice>{t(problem)}</Notice>}
          {notOpened ? (
            <Button arrow onClick={openAgain}>{t("review.back")}</Button>
          ) : online ? (
            <Button arrow aria-busy={sending} onClick={() => void send()}>{sending ? t("common.busy") : t("review.send")}</Button>
          ) : (
            <Button kind="disabled">{t("review.send")}</Button>
          )}
        </>
      }
    >
      <div className={b.heading}>
        <Title as="h1" size={44}>{t("review.summary")}</Title>
        <p className={u.help17}>{isOnlyMe(members) ? t("review.summary.helpMe") : t("review.summary.help", { list: joinNames(locale, members.map((m) => t("review.for", { name: m.member.name }))) })}</p>
      </div>
      <EveryAnswer members={members} answerOf={(m, block) => answers[m.member.id]?.[block]} apart />
    </Screen>
  );
}
