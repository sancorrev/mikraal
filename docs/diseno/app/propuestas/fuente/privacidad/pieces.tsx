import type { ReactNode } from "react";
import { OptionGroup } from "@/components/controls";
import { Top } from "@/components/inside/activities/pieces";
import { Title } from "@/components/inside/pieces";
import { Icon } from "@/components/ui";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";
import s from "./proposal.module.css";

export const HERE = "/familia/privacidad";
/** The purple top, what there is under it and, if there is one, its action. */
export function Page(props: { back?: string; name: string; title: string; intro?: string; top?: ReactNode; foot?: ReactNode; children: ReactNode }) {
  return (
    <main className={u.page}>
      <Top href={props.back ?? HERE} back name={props.name}>
        <div className={a.heading}>
          <Title as="h1" size={34}>{props.title}</Title>
          {props.intro && <p className={a.strong}>{props.intro}</p>}
          {props.top}
        </div>
      </Top>
      <div className={[u.margin, a.body].join(" ")}>{props.children}</div>
      {props.foot && <div className={a.foot}>{props.foot}</div>}
    </main>
  );
}
export const Lines = ({ lines }: { lines: readonly { icon: Parameters<typeof Icon>[0]["name"]; text: ReactNode }[] }) => (
  <ul className={s.steps}>{lines.map(({ icon, text }, i) => <li key={i}><Icon name={icon} /><span>{text}</span></li>)}</ul>
);
/** One of a few, each with what it means. */
export function Choose<T extends string>(props: { label: string; value?: T; onChange: (v: T) => void; options: readonly { value: T; title: string; help?: string }[] }) {
  return (
    <OptionGroup
      label={props.label} className={s.answers} optionClassName={s.answer} value={props.value} onChange={props.onChange}
      options={props.options.map(({ value, title, help }) => ({ value, label: <><span aria-hidden="true" className={s.dot}><Icon name="check" size={18} /></span><span><b>{title}</b>{help}</span></> }))}
    />
  );
}
