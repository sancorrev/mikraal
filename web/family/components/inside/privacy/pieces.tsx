"use client";

import type { ReactNode } from "react";
import { OptionGroup } from "@/components/controls";
import { Bar, Top } from "@/components/inside/activities/pieces";
import { Title } from "@/components/inside/pieces";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useT } from "@/components/Locale";
import { ButtonLink, Icon, type IconName } from "@/components/ui";
import type { MessageKey } from "@mikraal/common/i18n";
import { COPY, PRIVACY } from "@/lib/privacy/places";
import a from "@/components/inside/activities/activities.module.css";
import u from "@/components/inside/inside.module.css";
import s from "./privacy.module.css";

/** The purple top, what there is under it and, if there is one, its action. */
export function PrivacyPage(props: { title?: string; intro?: string; sign?: { icon: IconName; text: string }; foot?: ReactNode; busy?: boolean; children: ReactNode }) {
  const t = useT();
  return (
    <main className={u.page} aria-busy={props.busy}>
      <Top href={PRIVACY} label="privacy.back" back name={t("privacy.title")}>
        {props.title && (
          <div className={a.heading}>
            <Title as="h1" size={34}>{props.title}</Title>
            {props.intro && <p className={a.strong}>{props.intro}</p>}
            {props.sign && <p className={a.sign}><Icon name={props.sign.icon} /><span>{props.sign.text}</span></p>}
          </div>
        )}
      </Top>
      <div className={[u.margin, a.body].join(" ")}>{props.children}</div>
      {props.foot && <div className={a.foot}>{props.foot}</div>}
    </main>
  );
}

/** A white screen of these, with its way back. Without `label` it goes where the person was. */
export function PrivacyForm(props: { back: { href: string; label?: MessageKey; arrow?: boolean; name: string }; busy?: boolean; foot?: ReactNode; children: ReactNode }) {
  const { href, label, arrow, name } = props.back;
  return (
    <main className={u.page} aria-busy={props.busy}>
      <div className={a.form}>
        <Bar href={href} label={label} back={arrow} name={name} />
        {props.children}
      </div>
      {props.foot && <div className={a.foot}>{props.foot}</div>}
    </main>
  );
}

/** What one of these screens shows before it has its data. */
export function Waiting({ loaded, messages, titled }: { loaded: { error?: unknown; loading: boolean; reload: () => void }; messages?: Partial<Record<string, MessageKey>>; titled?: boolean }) {
  if (loaded.error !== undefined && !loaded.loading) return <LoadFailed error={loaded.error} retry={loaded.reload} messages={messages} />;
  return <Loading untitled={titled} />;
}

export const Lines = ({ lines }: { lines: readonly { icon: IconName; text: string }[] }) => (
  <ul className={s.steps}>{lines.map(({ icon, text }) => <li key={text}><Icon name={icon} /><span>{text}</span></li>)}</ul>
);

/** One of a few, each with what it means. */
export function Choose<T extends string>(props: { label: string; value?: T; onChange: (v: T) => void; options: readonly { value: T; title: string; help?: string }[] }) {
  return (
    <OptionGroup
      label={props.label}
      className={s.answers}
      optionClassName={s.answer}
      value={props.value}
      onChange={props.onChange}
      options={props.options.map(({ value, title, help }) => ({
        value, label: <><span aria-hidden="true" className={s.dot}><Icon name="check" size={18} /></span><span><b>{title}</b>{help}</span></>,
      }))}
    />
  );
}

/** Before anything that cannot be recovered. */
export function CopyFirst() {
  const t = useT();
  return <ButtonLink href={COPY} kind="quiet" trailing="download">{t("copy.first")}</ButtonLink>;
}
