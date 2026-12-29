"use client";

import { AnswerCard, DataLines, Said } from "@/components/inside/AnswerCard";
import { useLocale, useT } from "@/components/Locale";
import { capital } from "@/lib/health/describe";
import { fullName, relationshipText } from "@/lib/people";
import { blockTitle, documentLines, namesOf } from "@/lib/update-periods/describe";
import type { TogetherBlock } from "@/lib/update-periods/review";
import type { BlockAnswer } from "@/lib/update-periods/types";
import type { Reviewed } from "./usePeriod";

/** What the group has about everybody, with a pair of answers for all of them. `done`, those already answered apart. */
export function Card(props: { block: TogetherBlock; people: readonly Reviewed[]; done: readonly { name: string; text: string }[]; value?: BlockAnswer; onAnswer: (value: BlockAnswer | undefined) => void }) {
  const t = useT();
  const locale = useLocale();
  const { block, people } = props;
  const documents = block === "documents";
  return (
    <AnswerCard<BlockAnswer>
      title={blockTitle(t, locale, block, people)}
      done={props.done}
      value={props.value}
      options={[{ value: "unchanged", label: t(documents ? "review.seen" : "review.same") }, { value: "changed", label: t(documents ? "review.sendNew" : "review.change") }]}
      onAnswer={props.onAnswer}
    >
      {block === "data" && <DataLines people={people.map((p) => ({ name: p.member.name, isMe: p.isMe, data: p.data }))} />}
      {block === "guardians" && <Carers people={people} />}
      {documents && people.map((p) => <Said key={p.member.id} title={p.isMe ? undefined : p.member.name} lines={documentLines(t, locale, p.documents)} />)}
    </AnswerCard>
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
