"use client";

import { Row, RowIcon, Initial, Section, Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { ButtonLink } from "@/components/ui";
import { price } from "@/lib/activities/describe";
import { dayOfMonth } from "@/lib/activities/days";
import { dayMonth, weekdayDate } from "@/lib/dates";
import { capital } from "@/lib/health/describe";
import { shortName } from "@/lib/groups/names";
import { inReviewPlace, inReviewTitle, isRecordChange, pendingPlace, pendingText } from "@/lib/home/describe";
import type { HomeBoard, HomeInReview, HomeMember, HomePendingItem } from "@/lib/home/types";
import { announcementPlace, NOTICES } from "@/lib/notices/places";
import { joinNames } from "@/lib/people";
import u from "@/components/inside/inside.module.css";
import s from "./home.module.css";

/** «Nora y Mario», «Tú», or nothing if there is no name yet. */
function useNames() {
  const t = useT();
  const locale = useLocale();
  return (members: readonly HomeMember[]) =>
    joinNames(locale, members.flatMap((m) => (m.isMe ? [t("home.you")] : m.name ? [m.name] : [])));
}

/** How much each payment is, once known: the home itself never says it. */
export type Amounts = ReadonlyMap<string, number>;
const UNKNOWN: Amounts = new Map();

/** An application is told by whose it is and in which group; anything else, by its own name. */
function usePendingWords(item: HomePendingItem, amounts: Amounts) {
  const t = useT();
  const locale = useLocale();
  const names = useNames()(item.members);
  const words = pendingText(item);
  const deadline = item.deadline && t(item.overdue ? "home.overdue" : "home.until", { date: weekdayDate(locale, item.deadline) });
  const isPlace = item.target.screen === "enrollment";
  const group = isPlace && item.reference ? shortName(item.reference.name) : "";
  const cents = item.kind === "payment-to-send" ? amounts.get(item.target.referenceId ?? "") : undefined;
  if (cents !== undefined) {
    const amount = price(locale, cents);
    const inTime = item.deadline && !item.overdue;
    return {
      who: names,
      title: item.reference?.name ?? t(words.title),
      detail: inTime ? t("home.toPayUntil", { amount, date: dayOfMonth(locale, item.deadline!) }) : [t("home.toPayAmount", { amount }), deadline].filter(Boolean).join(" · "),
      short: inTime ? t("home.toPayShort", { amount, date: dayMonth(locale, item.deadline!) }) : [amount, deadline].filter(Boolean).join(" · "),
      button: t("payment.pay", { amount }),
    };
  }
  const detail = [words.detail && t(words.detail), deadline].filter(Boolean).join(" · ");
  return {
    who: isPlace ? group : names,
    title: isPlace ? (names ? t("home.placeFor", { name: names }) : t(words.title)) : (item.reference?.name ?? t(words.title)),
    detail,
    /** In a row, beside whose it is. */
    short: detail,
    button: t(words.button),
  };
}

/** The first thing to do: big, and with the only button of the purple part. */
export function FeaturedPending({ item, amounts = UNKNOWN }: { item: HomePendingItem; amounts?: Amounts }) {
  const { who, title, detail, button } = usePendingWords(item, amounts);
  return (
    <section className={s.featured}>
      <div className={s.featuredText}>
        {who && <p className={s.who}>{who}</p>}
        <Title as="h2" size={34}>{title}</Title>
        <p className={s.strong}>{detail}</p>
      </div>
      <ButtonLink href={pendingPlace(item)} kind="white" arrow>{button}</ButtonLink>
    </section>
  );
}

export function PendingRow({ item, amounts = UNKNOWN }: { item: HomePendingItem; amounts?: Amounts }) {
  const { who, title, short } = usePendingWords(item, amounts);
  return (
    <li>
      <Row
        href={pendingPlace(item)}
        lead={<Initial>{(item.members.length > 1 ? String(item.members.length) : who.charAt(0)) || "·"}</Initial>}
        title={title}
        detail={[who, short].filter(Boolean).join(" · ")}
      />
    </li>
  );
}

function HandsRow({ item }: { item: HomeInReview }) {
  const t = useT();
  const locale = useLocale();
  const names = useNames()(item.members);
  const isPlace = item.target.screen === "enrollment";
  const date = weekdayDate(locale, item.since);
  // Of a change in the record, only that there is one: never whether it is of health or of data (33 of the proposals).
  const isChange = isRecordChange(item);
  const change = item.target.forMe ? t("home.changeOfMine") : t("home.changeOf", { name: names });
  const title = isChange ? change : isPlace && names ? t("home.placeFor", { name: names }) : (!isPlace && item.reference?.name) || t(inReviewTitle(item));
  const detail = isPlace
    ? [item.reference && shortName(item.reference.name), t("home.sentOn", { date })]
    : [isChange ? "" : names, t("home.inReviewSince", { date })];
  return <li><Row plain href={inReviewPlace(item)} lead={<RowIcon name="clock" />} title={title} detail={detail.filter(Boolean).join(" · ")} /></li>;
}

/** «En el tablón»: the soonest ones of the group's board. */
export function Pinned({ board }: { board: HomeBoard }) {
  const t = useT();
  const locale = useLocale();
  if (board.pinned.length === 0) return null;
  return (
    <Section title={t("home.board")} className={u.tight}>
      <ul className={[u.rows, u.rowsPlain].join(" ")}>
        {board.pinned.map(({ id, title, date, read }) => (
          <li key={id}>
            <Row
              plain
              href={announcementPlace(id)}
              lead={<RowIcon name="calendar" />}
              title={title}
              detail={t("home.boardRow", { date: capital(weekdayDate(locale, date), locale), read: t(read ? "notices.read" : "notices.unread") })}
            />
          </li>
        ))}
      </ul>
      {board.pinnedTotal > board.pinned.length && <ButtonLink href={NOTICES} kind="quiet" arrow>{t("home.wholeBoard")}</ButtonLink>}
    </Section>
  );
}

/** What the family sent and the group has not answered. It never counts as pending, so it has no background. */
export function Hands({ items }: { items: readonly HomeInReview[] }) {
  const t = useT();
  if (items.length === 0) return null;
  return (
    <Section title={t("home.inGroupHands")} className={u.tight}>
      <ul className={[u.rows, u.rowsPlain].join(" ")}>
        {items.map((item) => <HandsRow key={`${item.kind}-${item.target.referenceId}-${item.target.memberIds.join()}`} item={item} />)}
      </ul>
    </Section>
  );
}
