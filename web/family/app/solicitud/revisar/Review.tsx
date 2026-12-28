"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { parseDate, sectionFor } from "@mikraal/common/enrollment";
import type { MessageKey } from "@mikraal/common/i18n";
import { useLocale, useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, Headline, Notice, SquareButton } from "@/components/ui";
import { longDate } from "@/lib/dates";
import { enrollmentsApi } from "@/lib/enrollment/client";
import { clearDrafts } from "@/lib/enrollment/local-draft";
import { rememberSent } from "@/lib/enrollment/sent";
import { applicationError, STEPS, useApplication } from "@/lib/enrollment/useApplication";
import { ApiError } from "@/lib/http";
import { useStepNav } from "@/lib/step-nav";
import { FROM_REVIEW } from "../nombre/Name";
import { StepAction, StepTop } from "../parts";
import { fullName, relationshipText } from "@/lib/people";
import s from "../application.module.css";

/**
 * 13 · ¿Está todo bien? Step 5. The pencils go to 09 and 11 and come back here. Pressing «Enviar» twice, or
 * again after losing the connection, sends one application: the id is the same and the server knows it.
 */
export function Review() {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const { local, failed, retry } = useApplication(STEPS.review);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [error, setError] = useState<MessageKey>();

  const draft = local?.draft;
  const member = draft?.member ?? {};
  const name = member.name ?? "";
  const birth = parseDate(member.birthDate);
  const round = local?.group.roundName ?? "";
  const section = local && birth ? sectionFor(local.group.sections, round, birth.year) : undefined;

  const send = async () => {
    if (!draft || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      try {
        await enrollmentsApi.save(draft);
      } catch (e) {
        // Already sent (a second press, or an answer lost on the way): sending again returns the same.
        if (!(e instanceof ApiError && e.code === "transition-not-allowed")) throw e;
      }
      const sent = await enrollmentsApi.submit(draft.id);
      rememberSent(sent);
      await clearDrafts();
      nav.replace(STEPS.sent);
    } catch (e) {
      setError(applicationError(e));
      sending.current = false;
      setBusy(false);
    }
  };

  const message = error ?? (failed !== undefined ? applicationError(failed) : undefined);
  return (
    <Screen
      header={<StepTop step={5} back={STEPS.guardians} />}
      gap={24}
      onSubmit={send}
      actions={
        <>
          {message && <Notice>{t(message)}</Notice>}
          <StepAction label={t("application.review.send")} ready={Boolean(local)} busy={busy} failed={failed !== undefined} retry={retry} />
        </>
      }
    >
      <Headline>{t("application.review.title")}</Headline>
      {local && (
        <div className={s.reviewStack}>
          <section className={s.memberCard} aria-labelledby="review-member">
            <span className={s.cardEdit}>
              <SquareButton small icon="pencil" label={t("application.review.editMember", { name })} onClick={() => nav.forward(`${STEPS.name}?${FROM_REVIEW}`)} />
            </span>
            <h2 id="review-member" className={[s.display, s.memberName].join(" ")}>
              {name}
              <br />
              {member.surnames}
            </h2>
            <p className={s.memberFacts}>
              {birth && longDate(locale, birth)}
              <br />
              {section ? t("application.review.round", { section: section.name, round }) : t("application.review.waitlist", { round })}
            </p>
          </section>
          <section className={s.guardiansCard} aria-labelledby="review-guardians">
            <span className={s.cardEdit}>
              <SquareButton small icon="pencil" label={t("application.review.editGuardians", { name })} onClick={() => nav.forward(`${STEPS.guardians}?${FROM_REVIEW}`)} />
            </span>
            <h2 id="review-guardians" className={s.guardiansTitle}>{t("application.review.guardians", { name })}</h2>
            {(draft?.guardians ?? []).map((g, i) => (
              <p key={i} className={s.guardianRow}>
                <span className={s.guardianRole}>{relationshipText(t, g.relationship)}</span>
                <span className={s.guardianName}>{fullName(g)}</span>
              </p>
            ))}
          </section>
        </div>
      )}
      {local && (
        <p className={s.privacy}>
          {t("application.review.privacy", { group: local.group.name })}{" "}
          <Link href="/privacidad">{t("application.review.readMore")}</Link>
        </p>
      )}
    </Screen>
  );
}
