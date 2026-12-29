"use client";

import { AnswerPair } from "@/components/inside/AnswerPair";
import { Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { capital } from "@/lib/health/describe";
import { fullName, joinNames, relationshipText } from "@/lib/people";
import { blockTitle, dataLines, documentLines, isOnlyMe, namesOf } from "@/lib/update-periods/describe";
import type { TogetherBlock } from "@/lib/update-periods/review";
import type { BlockAnswer } from "@/lib/update-periods/types";
import type { Reviewed } from "./usePeriod";
import b from "@/components/inside/blocks.module.css";
import s from "./review.module.css";

/** What the group has about everybody, with a pair of answers for all of them. `done`, those already answered apart. */
export function Card(props: { block: TogetherBlock; people: readonly Reviewed[]; done: readonly { name: string; text: string }[]; value?: BlockAnswer; onAnswer: (value: BlockAnswer | undefined) => void }) {
  const t = useT();
  const locale = useLocale();
  const { block, people } = props;
  const title = blockTitle(t, locale, block, people);
  const documents = block === "documents";
  return (
    <section className={b.block}>
      <Title as="h2" size={27}>{title}</Title>
      {block === "data" && dataLines(t, locale, people.map((p) => ({ name: p.member.name, data: p.data }))).map((d, i) => <Said key={i} title={isOnlyMe(people) ? undefined : joinNames(locale, d.names)} lines={d.lines} />)}
      {block === "guardians" && <Carers people={people} />}
      {documents && people.map((p) => <Said key={p.member.id} title={p.isMe ? undefined : p.member.name} lines={documentLines(t, locale, p.documents)} />)}
      {props.done.map((d) => <Said key={d.name} title={d.name} lines={[d.text]} />)}
      <AnswerPair<BlockAnswer>
        low
        white
        label={title}
        value={props.value}
        options={[{ value: "unchanged", label: t(documents ? "review.seen" : "review.same") }, { value: "changed", label: t(documents ? "review.sendNew" : "review.change") }]}
        onChange={props.onAnswer}
      />
    </section>
  );
}

/** Those who look after them, once each. If it is not of everybody, it says of whom. */
function Carers({ people }: { people: readonly Reviewed[] }) {
  const t = useT();
  const locale = useLocale();
  const all = new Map(people.flatMap((p) => p.carers).map((c) => [c.personId, c]));
  if (all.size === 0) return <Said lines={[t("review.noCarers")]} />;
  return [...all.values()].map((c) => {
    const of = people.filter((p) => p.carers.some((x) => x.personId === c.personId));
    const only = of.length < people.length ? ` · ${t("review.onlyOf", { list: namesOf(locale, of) })}` : "";
    const relationship = capital(relationshipText(t, c.relationship), locale);
    return <Said key={c.personId} title={relationship || undefined} lines={[fullName(c) + only]} />;
  });
}

function Said({ title, lines }: { title?: string; lines: readonly string[] }) {
  return (
    <div className={b.closer}>
      {title && <h3 className={b.name}>{title}</h3>}
      {lines.map((l) => <p key={l} className={s.said}>{l}</p>)}
    </div>
  );
}
