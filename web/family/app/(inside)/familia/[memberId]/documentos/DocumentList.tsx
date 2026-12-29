"use client";

import { useInside } from "@/components/inside/InsideProvider";
import { Row, RowIcon, Section, Segments, Tick, Title, WithBar } from "@/components/inside/pieces";
import { Loading, LoadFailed, Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { ButtonLink, SquareLink } from "@/components/ui";
import { dayMonth, dayMonthYear, weekdayDate } from "@/lib/dates";
import { documentsApi } from "@/lib/documents/client";
import { blockOf, isSigned, type Block } from "@/lib/documents/describe";
import type { DocumentOverview, FamilyDocument } from "@/lib/documents/types";
import { whoseOf, type Whose } from "@/lib/whose";
import { RejectedCard } from "./RejectedCard";
import u from "@/components/inside/inside.module.css";
import s from "../../family.module.css";

/** 17 · The documents of a child, or one's own: first what needs doing, then what the group has and what is up to date. */
export function DocumentList({ memberId }: { memberId: string }) {
  const t = useT();
  const loaded = useLoaded(
    memberId,
    async () => {
      const [whose, overview] = await Promise.all([whoseOf(memberId), documentsApi.of(memberId)]);
      return { whose, overview };
    },
    { watch: true },
  );
  const { data } = loaded;
  const { onlyMe } = useInside();
  // Without the record, or when it is the whole of «Mi ficha», there is nothing behind but that.
  const back = onlyMe || data?.whose.myRights.includes("view") === false ? "/familia" : `/familia/${memberId}`;
  return (
    <WithBar busy={loaded.loading}>
      <div className={[u.margin, s.page].join(" ")}>
        <SquareLink href={back} label={t("common.back")} />
        {data ? (
          <>
            <Staleness at={loaded.at} error={loaded.error} />
            <Content {...data} />
          </>
        ) : loaded.error === undefined || loaded.loading ? (
          <Loading />
        ) : (
          <LoadFailed error={loaded.error} retry={loaded.reload} messages={{ "not-found": "child.notFound", "missing-right": "family.notAllowed" }} />
        )}
      </div>
    </WithBar>
  );
}

function Content({ whose, overview }: { whose: Whose; overview: DocumentOverview }) {
  const t = useT();
  const of = (block: Block) => overview.documents.filter((d) => blockOf(d) === block);
  const rejected = of("rejected");
  const mayDeliver = whose.myRights.includes("documents");
  const list = (block: Block, plain: boolean) => (
    <ul className={[u.rows, plain ? u.rowsPlain : ""].join(" ")}>
      {of(block).map((d) => <DocumentRow key={d.type.id} document={d} whose={whose} plain={plain} />)}
    </ul>
  );
  return (
    <>
      <div className={s.titleBlock}>
        <Title as="h1" size={44}>{whose.isMe ? t("me.documents") : t("documents.title", { name: whose.name })}</Title>
        {overview.total > 0 && (
          <>
            <p className={s.semibold}>{t("child.upToDate", { done: overview.upToDate, total: overview.total })}</p>
            <Segments done={overview.upToDate} total={overview.total} />
          </>
        )}
      </div>
      {overview.documents.length === 0 && <p>{t("documents.none")}</p>}
      {!mayDeliver && <p>{t("documents.notAllowed", { name: whose.name })}</p>}
      {rejected.map((d) => (
        <RejectedCard key={d.type.id} request={d.lastRejected!} title={d.type.name}>
          {mayDeliver && <ButtonLink href={`/familia/${whose.place}/documentos/${d.type.id}/entregar`} arrow>{t("documents.sendAgain")}</ButtonLink>}
        </RejectedCard>
      ))}
      {of("to-do").length > 0 && <Section title={t(rejected.length > 0 ? "home.more" : "documents.yourTurn")}>{list("to-do", false)}</Section>}
      {of("in-review").length > 0 && <Section title={t("home.inGroupHands")} className={u.tight}>{list("in-review", true)}</Section>}
      {of("up-to-date").length > 0 && <Section title={t("documents.upToDate")} className={u.tight}>{list("up-to-date", true)}</Section>}
      {of("optional").length > 0 && <Section title={t("documents.optional")} className={u.tight}>{list("optional", true)}</Section>}
    </>
  );
}

/** In one line, how the document is and until when it is valid. */
function useDetail() {
  const t = useT();
  const locale = useLocale();
  return (d: FamilyDocument): string => {
    if (d.signature) {
      const date = dayMonth(locale, d.signature.signedAt);
      return d.signature.signedByMe ? t("documents.signedByMe", { date }) : t("documents.signedBy", { name: d.signature.signedBy, date });
    }
    const block = blockOf(d);
    if (isSigned(d)) return t("documents.signaturePending");
    if (block === "in-review" && d.openRequest) return t("home.inReviewSince", { date: weekdayDate(locale, d.openRequest.submittedAt) });
    if (d.status === "expired" && d.expiresOn) return t("documents.expiredOn", { date: dayMonthYear(locale, d.expiresOn) });
    if (d.status === "expiring-soon" && d.expiresOn) return t("documents.expiresOn", { date: dayMonth(locale, d.expiresOn) });
    if (block === "to-do") return t("home.missing");
    if (block === "optional") return t("documents.optionalDetail");
    const validity =
      d.type.validity === "permanent"
        ? t("documents.noExpiry")
        : d.type.validity === "round" || !d.expiresOn
          ? t("documents.thisRound")
          : t("documents.expiresOn", { date: dayMonthYear(locale, d.expiresOn) });
    return `${t("documents.upToDate")} · ${validity}`;
  };
}

/** What is signed opens its text and its signature; what is delivered, its detail (README of the proposals, 24). */
const placeOf = (d: FamilyDocument, whose: Whose) =>
  isSigned(d) ? `/firmar/${d.type.id}/${whose.id}` : d.type.documentClass === "form" ? `/familia/${whose.place}/salud` : `/familia/${whose.place}/documentos/${d.type.id}`;

function DocumentRow({ document: d, whose, plain }: { document: FamilyDocument; whose: Whose; plain: boolean }) {
  const detail = useDetail()(d);
  const block = blockOf(d);
  const lead = block === "up-to-date" ? <Tick /> : block === "in-review" ? <RowIcon name="clock" /> : block === "to-do" ? <RowIcon name="attention" /> : undefined;
  return <li><Row plain={plain} href={placeOf(d, whose)} lead={lead} title={d.type.name} detail={detail} /></li>;
}
