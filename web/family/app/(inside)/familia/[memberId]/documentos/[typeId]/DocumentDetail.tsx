"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Section, Title, WithBar } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { ButtonLink, Icon, SquareLink } from "@/components/ui";
import { dayMonth, dayMonthYear, longDay, weekdayDate } from "@/lib/dates";
import { documentsApi } from "@/lib/documents/client";
import { historyOf, isSigned, reviewerKey, viewerKeys } from "@/lib/documents/describe";
import type { ChangeRequest, DocumentContent, FamilyDocumentDetail } from "@/lib/documents/types";
import { joinNames } from "@/lib/people";
import { whoseOf, type Whose } from "@/lib/whose";
import { RejectedCard } from "../RejectedCard";
import { OpenPages } from "./OpenPages";
import u from "@/components/inside/inside.module.css";
import s from "../../../family.module.css";

/** 24 · One document: how it is, who sees it and what has happened to it. What is signed has its own screen (19). */
export function DocumentDetail({ memberId, typeId }: { memberId: string; typeId: string }) {
  const t = useT();
  const router = useRouter();
  const loaded = useLoaded(
    `${memberId}/${typeId}`,
    async () => {
      const [whose, detail] = await Promise.all([whoseOf(memberId), documentsApi.detail(memberId, typeId)]);
      return { whose, detail };
    },
    { watch: true },
  );
  const { data } = loaded;
  const signed = data && isSigned(data.detail.document);
  const signFor = signed ? data.whose.id : undefined;
  useEffect(() => {
    if (signFor) router.replace(`/firmar/${typeId}/${signFor}`);
  }, [signFor, router, typeId]);
  return (
    <WithBar busy={loaded.loading}>
      <div className={[u.margin, s.page, s.detail].join(" ")}>
        <div className={s.top}>
          <SquareLink href={`/familia/${memberId}/documentos`} label={t("common.back")} />
          <p className={s.topName}>{data?.whose.name}</p>
        </div>
        {data && !signed ? (
          <>
            <Staleness at={loaded.at} error={loaded.error} />
            <Content {...data} />
          </>
        ) : loaded.error === undefined || loaded.loading ? (
          <Loading like="card" />
        ) : (
          <LoadFailed error={loaded.error} retry={loaded.reload} messages={{ "not-found": "document.notFound", "missing-right": "family.notAllowed" }} />
        )}
      </div>
    </WithBar>
  );
}

const TICK = "tick";

/** One state of the document, always with its icon and its word. */
function StateBlock(props: { icon: typeof TICK | "clock" | "calendar" | "attention"; title: string; text?: ReactNode; urgent?: boolean; children?: ReactNode }) {
  return (
    <section className={props.urgent ? u.lilaCard : s.stateBlock}>
      <div className={s.stateText}>
        <Title as="h2" size={34} className={s.stateTitle}>
          {props.icon === TICK ? <span aria-hidden="true" className={u.tick}><Icon name="check" size={18} /></span> : <Icon name={props.icon} size={28} />}
          <span>{props.title}</span>
        </Title>
        {props.text && <p>{props.text}</p>}
      </div>
      {props.children}
    </section>
  );
}

function Content({ whose, detail }: { whose: Whose; detail: FamilyDocumentDetail }) {
  const t = useT();
  const locale = useLocale();
  const { document: d, current } = detail;
  const section = whose.section?.name;
  const viewers = joinNames(locale, viewerKeys(detail.visibleTo, section).map((key) => t(key, { section: section ?? "" })));
  return (
    <>
      <div className={s.intro}>
        <Title as="h1" size={44}>{d.type.name}</Title>
        {d.type.explanation && <p className={s.soft}>{d.type.explanation}</p>}
      </div>
      {current && <Current whose={whose} detail={detail} content={current.content} />}
      {d.openRequest && <InReview whose={whose} detail={detail} request={d.openRequest} />}
      {!d.openRequest && d.lastRejected && (
        <RejectedCard request={d.lastRejected}><Deliver whose={whose} detail={detail} label={t("documents.sendAgain")} /></RejectedCard>
      )}
      {!current && !d.openRequest && !d.lastRejected && (
        <StateBlock icon="attention" title={t(d.actionNeeded ? "document.missing" : "documents.optional")} text={t(d.actionNeeded ? "document.missingHelp" : "document.optionalHelp")} urgent={d.actionNeeded}>
          <Deliver whose={whose} detail={detail} label={t("documents.deliver")} />
        </StateBlock>
      )}
      <Section title={t("document.whoSees")} className={s.close}>
        <ul className={s.viewers}>
          <li>
            <p className={u.help}>{t("document.inGroup")}</p>
            <p className={s.semibold}>{viewers.charAt(0).toLocaleUpperCase(locale) + viewers.slice(1)}</p>
          </li>
          <li>
            <p className={u.help}>{t("document.inFamily")}</p>
            <p className={s.semibold}>{whose.isMe ? t("me.viewers") : t("document.familyViewers", { name: whose.name })}</p>
          </li>
        </ul>
      </Section>
      {detail.history.length > 0 && <History requests={detail.history} />}
    </>
  );
}

/** Sending one, or who decides it if the account cannot. */
function Deliver({ whose, detail, label }: { whose: Whose; detail: FamilyDocumentDetail; label: string }) {
  const t = useT();
  if (!whose.myRights.includes("documents")) return <p>{t("documents.notAllowed", { name: whose.name })}</p>;
  return <ButtonLink href={`/familia/${whose.place}/documentos/${detail.document.type.id}/entregar`} arrow>{label}</ButtonLink>;
}

const seeLabel = (t: ReturnType<typeof useT>, files: number) => (files === 1 ? t("document.seeOne") : t("document.seePages", { count: files }));

/** The one that counts for the group, whatever is in review. */
function Current({ whose, detail, content }: { whose: Whose; detail: FamilyDocumentDetail; content: DocumentContent }) {
  const t = useT();
  const locale = useLocale();
  const { document: d } = detail;
  const expiresOn = d.expiresOn ?? content.expiresOn;
  // One already on its way, or a rejected one with its own button: no second button here.
  const canRenew = !d.openRequest && !d.lastRejected;
  if (d.status === "expired" && expiresOn) {
    const date = dayMonth(locale, expiresOn);
    return (
      <StateBlock icon="attention" title={t("document.expired")} text={t(canRenew ? "document.expiredHelp" : "document.expiredOnly", { date })} urgent={canRenew}>
        {canRenew && <Deliver whose={whose} detail={detail} label={t("documents.sendNew")} />}
        <OpenPages files={content.files} label={t("document.seeExpired")} white={canRenew} />
      </StateBlock>
    );
  }
  if (d.status === "expiring-soon" && expiresOn) {
    return (
      <StateBlock icon="calendar" title={t("document.expires", { date: dayMonth(locale, expiresOn) })} text={canRenew && t("document.expiresHelp")}>
        {canRenew && <Deliver whose={whose} detail={detail} label={t("documents.sendNew")} />}
        <OpenPages files={content.files} label={t("document.seeCurrent")} />
      </StateBlock>
    );
  }
  const validity =
    d.type.validity === "permanent" ? t("document.noExpiryHelp") : expiresOn ? `${t("document.expires", { date: longDay(locale, expiresOn) })}.` : t("document.approvedHelp");
  return (
    <StateBlock icon={TICK} title={t("document.upToDate")} text={validity}>
      <OpenPages files={content.files} label={d.openRequest ? t("document.seeCurrent") : seeLabel(t, content.files.length)} />
    </StateBlock>
  );
}

function InReview({ whose, detail, request }: { whose: Whose; detail: FamilyDocumentDetail; request: ChangeRequest }) {
  const t = useT();
  const locale = useLocale();
  const section = whose.section?.name;
  const who = t(reviewerKey(detail.reviewer, section), { section: section ?? "" });
  const files = request.submitted.files;
  return (
    <StateBlock
      icon="clock"
      title={t(detail.current ? "document.newInReview" : "document.inReview")}
      text={t("document.inReviewHelp", { who, date: weekdayDate(locale, request.submittedAt) })}
    >
      <OpenPages files={files} label={detail.current ? t("document.seeSent") : seeLabel(t, files.length)} />
      {whose.myRights.includes("documents") && (
        <Link href={`/familia/${whose.place}/documentos/${detail.document.type.id}/retirar`} className={s.link}>{t("document.withdraw")}</Link>
      )}
    </StateBlock>
  );
}

function History({ requests }: { requests: readonly ChangeRequest[] }) {
  const t = useT();
  const locale = useLocale();
  const corrected = (id: string) => {
    const r = requests.find((x) => x.id === id && x.status === "adjusted");
    return r?.result?.expiresOn && r.result.expiresOn !== r.submitted.expiresOn ? r.result.expiresOn : undefined;
  };
  return (
    <Section title={t("document.history")} className={s.close}>
      <ul className={s.history}>
        {historyOf(requests).map((e) => {
          const date = corrected(e.id);
          return (
            <li key={e.id} className={s.event}>
              <div className={s.eventLine}>
                <span className={s.semibold}>{t(e.label)}</span>
                <span className={u.help}>{dayMonthYear(locale, e.at)}</span>
              </div>
              {date && <p className={s.small}>{t("document.adjustedDate", { date: dayMonthYear(locale, date) })}</p>}
              {e.message && <p className={s.small}>«{e.message}»</p>}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
