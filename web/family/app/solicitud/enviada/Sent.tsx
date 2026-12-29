"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useLocale, useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, ButtonLink, Icon, Notice } from "@/components/ui";
import { dayAndMonth, isToday } from "@/lib/dates";
import { enrollmentsApi } from "@/lib/enrollment/client";
import { recallSent } from "@/lib/enrollment/sent";
import type { Enrollment } from "@/lib/enrollment/types";
import { applicationError, NO_DRAFT } from "@/lib/enrollment/useApplication";
import { shortName } from "@/lib/groups/names";
import { goingHome } from "@/lib/notifications/after-sending";
import { install, installWay, subscribeInstall } from "@/lib/install";
import { useAccessState } from "@/lib/useAccessState";
import s from "../application.module.css";

const latest = (list: Enrollment[]) =>
  list
    .filter((e) => e.status === "submitted" || e.status === "waitlisted")
    .sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""))[0];

/** The still mosaic of 14, as in its source: six tiles, two wide and three high. */
function StillMosaic() {
  const tile = (x: number, y: number, background: string, shapes: React.ReactNode, rotate = 0) => (
    <svg x={x} y={y} width="100.6" height="100.6" overflow="hidden">
      <rect x="-1" y="-1" width="103" height="103" fill={background} shapeRendering="crispEdges" />
      <g transform={`rotate(${rotate} 50 50)`}>{shapes}</g>
    </svg>
  );
  const [morado, claro, lila, oscuro] = ["#6F51F6", "#8A70FF", "#CFC4FF", "#3E27B8"];
  return (
    <svg aria-hidden="true" viewBox="0 0 200 300" className={s.sentMosaic}>
      {tile(100, 0, lila, <path d="M0 100A100 100 0 0 1 100 0A100 100 0 0 1 0 100Z" fill={morado} />)}
      {tile(0, 0, morado, <path d="M0 0H42A58 58 0 0 0 100 58V100A100 100 0 0 1 0 0Z" fill={claro} />)}
      {tile(100, 100, morado, <circle cx="50" cy="50" r="30" fill="#FFFFFF" />)}
      {tile(0, 100, morado, null)}
      {tile(0, 200, oscuro, <><path d="M0 100A100 100 0 0 1 100 0A100 100 0 0 1 0 100Z" fill={morado} /><path d="M-10 110L110 -10" stroke={oscuro} strokeWidth="9" /></>, 90)}
      {tile(100, 200, lila, <path d="M0 0H100A100 100 0 0 1 0 100Z" fill={morado} />, 180)}
    </svg>
  );
}

function InstallOffer() {
  const t = useT();
  const way = useSyncExternalStore(subscribeInstall, installWay, () => "none" as const);
  if (way === "none") return null;
  return (
    <section className={s.install} aria-labelledby="install-title">
      <h2 id="install-title" className={s.installTitle}>{t("application.install.title")}</h2>
      <p className={s.note}>{way === "iphone" ? t("application.install.iphone") : t("application.install.text")}</p>
      {way === "prompt" && <Button kind="secondary" onClick={() => void install()}>{t("application.install.button")}</Button>}
    </section>
  );
}

/**
 * 14 · Solicitud enviada. No going back. What it shows comes from the application the server returned: the one just
 * sent, or the one of `id` when it is opened from the home.
 */
export function Sent({ id }: { id?: string }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const { state, failed, retry } = useAccessState(["signed-in"]);
  const [sent, setSent] = useState<Enrollment | undefined>(() => (id ? undefined : recallSent()));
  const [error, setError] = useState<MessageKey>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!state || sent) return;
    let live = true;
    setError(undefined);
    (id ? enrollmentsApi.view(id) : enrollmentsApi.list().then(latest)).then(
      (found) => {
        if (!live) return;
        if (found) setSent(found);
        else router.replace(NO_DRAFT);
      },
      (e) => live && setError(applicationError(e)),
    );
    return () => {
      live = false;
    };
  }, [state, sent, router, attempt, id]);

  const message = error ?? (failed !== undefined ? applicationError(failed) : undefined);
  const waitlisted = sent?.status === "waitlisted";
  const section = sent?.expectedSection?.name;
  const firstSurname = sent?.member.surnames?.split(/\s+/)[0] ?? "";
  const when = sent?.submittedAt && !isToday(sent.submittedAt) ? dayAndMonth(locale, sent.submittedAt) : t("application.sent.today");

  return (
    <Screen
      top={
        <div className={s.sentTop}>
          <StillMosaic />
          {sent && (
            <>
              <p className={s.sentGroup}>
                {shortName(sent.group.name)}
                <br />
                {sent.roundName}
              </p>
              <p className={s.sentWho}>
                <span className={[s.display, s.sentName].join(" ")}>
                  {sent.member.name}
                  <br />
                  {firstSurname}
                </span>
                <span className={s.sentSection}>{waitlisted ? t("application.birth.waitlist") : section}</span>
              </p>
            </>
          )}
        </div>
      }
      gap={10}
      actions={
        <>
          {message && <Notice>{t(message)}</Notice>}
          {message && <Button kind="quiet" onClick={() => (state ? setAttempt((a) => a + 1) : retry())}>{t("common.retry")}</Button>}
          <ButtonLink href="/inicio" center onClick={(e) => goingHome(e, state?.account?.id, router.push)}>{t("application.sent.home")}</ButtonLink>
        </>
      }
    >
      {sent ? (
        <>
          <h1 className={[s.display, s.sentTitle].join(" ")}>{t("application.sent.title")}</h1>
          <p className={s.subtitleText}>{t("application.sent.subtitle")}</p>
          <ol className={s.timeline}>
            <li className={s.stage}>
              <span aria-hidden="true" className={s.marker}>
                <span className={s.markerDone}><Icon name="check" size={18} /></span>
                <span className={[s.line, s.lineDone].join(" ")} />
              </span>
              <span className={s.stageText}>
                <span className={s.stageTitle}>{t("application.sent.sent")}</span>
                <span className={s.stageDetail}>{when}</span>
              </span>
            </li>
            <li className={s.stage} aria-current="step">
              <span aria-hidden="true" className={s.marker}>
                <span className={s.markerNow} />
                <span className={s.line} />
              </span>
              <span className={s.stageText}>
                <span className={s.stageTitle}>{waitlisted ? t("application.sent.waitlisted") : t("application.sent.waiting")}</span>
                <span className={s.stageDetail}>
                  {waitlisted || !section ? t("application.sent.waitlistedDecides") : t("application.sent.decides", { section })}
                </span>
              </span>
            </li>
            <li className={[s.stage, s.stageLater].join(" ")}>
              <span aria-hidden="true" className={s.marker}>
                <span className={s.markerLater} />
              </span>
              <span className={s.stageText}>
                <span className={s.stageTitle}>{t("application.sent.documents")}</span>
                <span className={s.stageDetail}>{t("application.sent.documentsLater")}</span>
              </span>
            </li>
          </ol>
          <InstallOffer />
        </>
      ) : (
        <p className={s.note} aria-busy={!message}>{message ? "" : t("application.sent.loading")}</p>
      )}
    </Screen>
  );
}
