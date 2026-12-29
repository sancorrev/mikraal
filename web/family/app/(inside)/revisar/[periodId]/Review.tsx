"use client";

import { useEffect, useRef, useState } from "react";
import { CloseLink } from "@/components/inside/CloseLink";
import { useInside } from "@/components/inside/InsideProvider";
import { NotAllowed } from "@/components/inside/NotAllowed";
import { Edited, Initial, Row, RowButton, Tick, Title } from "@/components/inside/pieces";
import { fromReview, reviewPlace, useReview } from "@/components/inside/ReviewProvider";
import { Staleness } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, ButtonLink } from "@/components/ui";
import { weekdayDate } from "@/lib/dates";
import { shortName } from "@/lib/groups/names";
import { useStepNav } from "@/lib/step-nav";
import { answerText, blockTitle, namesOf } from "@/lib/update-periods/describe";
import { thingsLeft, TOGETHER, withoutAnswer, type TogetherBlock } from "@/lib/update-periods/review";
import type { BlockAnswer, UpdatePeriod } from "@/lib/update-periods/types";
import { AnswerLines, AnsweredLine, Line } from "./AnswerLines";
import { AlreadyAnswered } from "./AlreadyAnswered";
import { Card } from "./Card";
import { loadReview, placeOf, Waiting, type Reviewed } from "./usePeriod";
import u from "@/components/inside/inside.module.css";
import b from "@/components/inside/blocks.module.css";
import s from "./review.module.css";

/** 31 · «¿Sigue todo igual?»: each card answers for all the children at once; health, one by one. */
export function Review({ periodId }: { periodId: string }) {
  const t = useT();
  const locale = useLocale();
  // Another guardian may answer meanwhile.
  const loaded = useLoaded(periodId, () => loadReview(periodId), { watch: true });
  if (!loaded.data) return <Waiting back="/inicio" loaded={loaded} />;
  const { period, people } = loaded.data;
  if (!period) return <NotAllowed title={t("review.closed")} help={t("review.closed.help")} back="/inicio" />;
  if (people.length > 0) return <Form period={period} people={people} at={loaded.at} error={loaded.error} />;
  if (period.members.some((m) => m.confirmation)) return <AlreadyAnswered period={period} />;
  return <NotAllowed title={t("review.notAllowed")} help={t("review.notAllowed.help", { list: namesOf(locale, period.members) })} back="/inicio" />;
}

const CHOOSE: Partial<Record<TogetherBlock, string>> = { data: "datos", documents: "documentos" };

function Form({ period, people, at, error }: { period: UpdatePeriod; people: Reviewed[]; at?: string; error?: unknown }) {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const { group } = useInside();
  const { answers, answer } = useReview(period.id);
  /** Folded ones the person has opened again. */
  const [opened, setOpened] = useState<readonly TogetherBlock[]>([]);
  const list = useRef<HTMLDivElement>(null);
  /** What has just been folded or opened: the keyboard goes on from there. */
  const moved = useRef<TogetherBlock>(undefined);
  const left = thingsLeft(people, answers);
  const others = period.members.filter((m) => !people.some((p) => p.member.id === m.member.id));

  useEffect(() => {
    if (!moved.current) return;
    list.current?.querySelector<HTMLElement>(`[data-block="${moved.current}"] button`)?.focus();
    moved.current = undefined;
  }, [answers, opened]);

  const respond = (block: TogetherBlock, members: readonly Reviewed[], value: BlockAnswer | undefined) => {
    const choose = CHOOSE[block];
    if (value === "changed" && choose) {
      // Whose is only asked with several. What changes is not said here: it is sent from its own screen.
      const [only, ...more] = people;
      return nav.forward(block === "data" && more.length === 0 ? fromReview(`/familia/${only!.place}/datos/cambiar`, period.id) : `${reviewPlace(period.id)}/elegir/${choose}`);
    }
    moved.current = block;
    answer(members.map((m) => m.member.id), block, value);
    setOpened((o) => (value ? o.filter((x) => x !== block) : o));
  };
  const reopen = (block: TogetherBlock) => {
    moved.current = block;
    setOpened((o) => [...o, block]);
  };

  return (
    <Screen
      gap={28}
      offlineMessage="inside.offlineShort"
      header={<><CloseLink href="/inicio" /><p className={b.who}>{t("home.until", { date: weekdayDate(locale, period.deadline) })}</p></>}
      actions={
        left > 0 ? <Button kind="disabled">{t(left === 1 ? "review.leftOne" : "review.leftMany", { count: left })}</Button> : <ButtonLink href={`${reviewPlace(period.id)}/resumen`} arrow>{t("review.next")}</ButtonLink>
      }
    >
      <Staleness at={at} error={error} />
      <Title as="h1" size={44}>{t("review.title")}</Title>
      <div className={b.closer}>
        <p className={s.message}>«{period.message}»</p>
        {group && <p className={u.help}>{t("review.messageOf", { group: shortName(group.name) })}</p>}
      </div>
      {others.length > 0 && (
        <ul className={b.lines}>
          {others.map((m) => (m.confirmation ? <AnsweredLine key={m.member.id} member={m} confirmation={m.confirmation} /> : <Line key={m.member.id} title={m.member.name} detail={t("review.other")} />))}
        </ul>
      )}
      <div ref={list} className={s.cards}>
        {TOGETHER.map((block) => {
          const missing = withoutAnswer(people, answers, block);
          const isOpen = opened.includes(block);
          if (missing.length === 0 && !isOpen) {
            const changed = people.some((p) => answers[p.member.id]?.[block] === "changed");
            return (
              <div key={block} data-block={block} className={s.folded}>
                <RowButton
                  lead={changed ? <Edited /> : <Tick />}
                  title={blockTitle(t, locale, block, people)}
                  detail={<AnswerLines block={block} members={people} answerOf={(m) => answers[m.member.id]?.[block]} />}
                  onClick={() => reopen(block)}
                />
              </div>
            );
          }
          const shown = isOpen ? people : people.filter((p) => missing.includes(p));
          return (
            <div key={block} data-block={block} className={s.open}>
              <Card
                block={block}
                people={shown}
                done={people.filter((p) => !shown.includes(p)).map((p) => ({ name: p.member.name, text: answerText(t, block, answers[p.member.id]![block]!, p) }))}
                value={shown.every((p) => answers[p.member.id]?.[block] === answers[shown[0]!.member.id]?.[block]) ? answers[shown[0]!.member.id]?.[block] : undefined}
                onAnswer={(value) => respond(block, shown, value)}
              />
            </div>
          );
        })}
      </div>
      <section className={b.section}>
        <Title as="h2" size={27}>{t("health.section")}</Title>
        <p className={u.help17}>{t(people.every((p) => p.isMe) ? "review.health.apartMe" : "review.health.apart")}</p>
        <ul className={s.rows}>
          {people.map((m) => {
            const given = answers[m.member.id]?.health;
            return (
              <li key={m.member.id}>
                <Row
                  href={`${reviewPlace(period.id)}/salud/${placeOf(m)}`}
                  plain={given !== undefined}
                  lead={given === undefined ? <Initial>{m.member.name.charAt(0)}</Initial> : given === "changed" ? <Edited /> : <Tick />}
                  title={m.isMe ? t("health.ofMe") : t("health.of", { name: m.member.name })}
                  detail={given === undefined ? t("review.health.open") : answerText(t, "health", given, m)}
                />
              </li>
            );
          })}
        </ul>
      </section>
    </Screen>
  );
}
