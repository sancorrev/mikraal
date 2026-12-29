"use client";

import type { ReactNode } from "react";
import { useLocale, useT } from "@/components/Locale";
import { joinNames } from "@/lib/people";
import { dataLines, isOnlyMe, type ReviewedData } from "@/lib/update-periods/describe";
import { AnswerPair, type PairOption } from "./AnswerPair";
import { Title } from "./pieces";
import b from "./blocks.module.css";

/** What the group has, with a pair of answers for everybody in it (31 and 32). `done`, those already answered apart. */
export function AnswerCard<T extends string>(props: {
  title: string;
  children: ReactNode;
  done: readonly { name: string; text: string }[];
  options: readonly [PairOption<T>, PairOption<T>];
  value?: T;
  /** Without it there is nothing to ask. */
  onAnswer?: (value: T | undefined) => void;
}) {
  return (
    <section className={b.block}>
      <Title as="h2" size={27}>{props.title}</Title>
      {props.children}
      {props.done.map((d) => <Said key={d.name} title={d.name} lines={[d.text]} />)}
      {props.onAnswer && <AnswerPair<T> low white label={props.title} value={props.value} options={props.options} onChange={props.onAnswer} />}
    </section>
  );
}

/** The data of one or several people: what they share, said once. */
export function DataLines({ people }: { people: readonly { name: string; isMe: boolean; data: ReviewedData }[] }) {
  const t = useT();
  const locale = useLocale();
  return dataLines(t, locale, people).map((d, i) => <Said key={i} title={isOnlyMe(people) ? undefined : joinNames(locale, d.names)} lines={d.lines} />);
}

export function Said({ title, lines }: { title?: string; lines: readonly string[] }) {
  return (
    <div className={b.closer}>
      {title && <h3 className={b.name}>{title}</h3>}
      {lines.map((l) => <p key={l} className={b.said}>{l}</p>)}
    </div>
  );
}
