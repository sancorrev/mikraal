"use client";

import { OptionGroup } from "@/components/controls";
import { useT } from "@/components/Locale";
import s from "./inside.module.css";

const ALL = "all";

/** «Todos» or one person, on the purple top of 15 and 33. */
export function PersonSelector(props: { people: readonly { id: string; name: string; isMe: boolean }[]; person?: string; onPerson: (id: string | undefined) => void }) {
  const t = useT();
  return (
    <OptionGroup
      label={t("home.selector")}
      className={s.selector}
      optionClassName={s.person}
      options={[{ value: ALL, label: t("home.all") }, ...props.people.map((p) => ({ value: p.id, label: p.isMe ? t("home.me") : p.name }))]}
      value={props.person ?? ALL}
      onChange={(v) => props.onPerson(v === ALL ? undefined : v)}
    />
  );
}
