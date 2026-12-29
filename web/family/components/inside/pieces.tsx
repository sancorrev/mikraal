"use client";

import Link from "next/link";
import type { ElementType, ReactNode, Ref } from "react";
import { useT } from "@/components/Locale";
import { Button, Feather, FeatherTrio, Icon, type IconName } from "@/components/ui";
import { BottomBar } from "./BottomBar";
import s from "./inside.module.css";

const TITLE = { 52: s.t52, 44: s.t44, 34: s.t34, 27: s.t27 };

/** The four sizes of titles inside the app. */
export function Title(props: { as: ElementType; size: keyof typeof TITLE; children: ReactNode; className?: string; id?: string; ref?: Ref<HTMLElement>; focusable?: boolean; role?: string }) {
  const { as: Tag, size, children, className, id, ref, focusable, role } = props;
  return (
    <Tag ref={ref} id={id} role={role} tabIndex={focusable ? -1 : undefined} className={[s.title, TITLE[size], className].filter(Boolean).join(" ")}>
      {children}
    </Tag>
  );
}

/** A screen of the app's two places, with the bar at the bottom. */
export function WithBar({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return (
    <div className={s.page}>
      <main className={s.main} aria-busy={busy}>{children}</main>
      <BottomBar />
    </div>
  );
}

const FEATHERS = {
  pending: { className: s.featherPending, color: "var(--color-lila)" },
  upToDate: { className: s.featherUpToDate, color: undefined },
  noGroup: { className: s.featherNoGroup, color: undefined },
  record: { className: s.featherRecord, color: "var(--color-lila)" },
  signed: { className: s.featherSigned, color: undefined },
  sent: { className: s.featherSent, color: undefined },
  answered: { className: s.featherAnswered, color: undefined },
  choose: { className: s.featherChoose, color: undefined },
  child: { className: s.featherChild, color: undefined },
  invitation: { className: s.featherInvitation, color: "var(--color-lila)" },
  thanks: { className: s.featherThanks, color: undefined },
};

/** The purple top with its cut feather. `closed` rounds the bottom when nothing white goes over it. */
export function Zone(props: { children: ReactNode; feather: keyof typeof FEATHERS; closed?: boolean; className?: string }) {
  return (
    <header className={[s.zone, props.closed ? s.zoneClosed : "", props.className ?? ""].join(" ")}>
      <Feather {...FEATHERS[props.feather]} />
      {props.children}
    </header>
  );
}

/** The mark beside the group's name, or «mikraal» without a group. */
export function GroupMark({ name, onLight }: { name?: string; onLight?: boolean }) {
  const t = useT();
  return (
    <p className={s.mark}>
      <FeatherTrio className={s.markIcon} color={onLight ? "var(--color-morado)" : "var(--color-blanco)"} />
      <span>{name ?? t("app.name")}</span>
    </p>
  );
}

/** A text of the catalogue with one of its values standing out, as an address in the middle of a sentence. */
export function Highlighted({ text, value, placeholder }: { text: string; value: string; placeholder: string }) {
  const [before, after] = text.split(placeholder);
  if (after === undefined) return text;
  return <>{before}<strong className={s.highlighted}>{value}</strong>{after}</>;
}

/** The lila feather at the foot of the screens that only say or ask one thing. */
export const FootFeather = () => <Feather className={s.footFeather} color="var(--color-lila)" />;

/** A row that leads somewhere: with a grey background if it is the person's turn, without it if it is the group's. */
export function Row(props: { href: string; lead?: ReactNode; title: ReactNode; detail?: ReactNode; plain?: boolean }) {
  return (
    <Link href={props.href} className={[s.row, props.plain ? s.rowPlain : ""].join(" ")}>
      {props.lead}
      <span className={s.grow}>
        <span className={s.rowTitle}>{props.title}</span>
        {props.detail && <span className={s.rowDetail}>{props.detail}</span>}
      </span>
      <Icon name="chevronRight" size={20} />
    </Link>
  );
}

/** The look of a row for something that happens on the same screen. `over`, a line above its title. */
export function RowButton(props: { onClick: () => void; lead?: ReactNode; over?: ReactNode; title: ReactNode; detail?: ReactNode; plain?: boolean; trailing?: IconName; busy?: boolean }) {
  const { plain = true, trailing = "chevronRight" } = props;
  return (
    <button type="button" onClick={props.onClick} aria-busy={props.busy} className={[s.row, s.rowButton, plain ? s.rowPlain : ""].join(" ")}>
      {props.lead}
      <span className={s.grow}>
        {props.over && <span className={s.rowDetail}>{props.over}</span>}
        <span className={s.rowTitle}>{props.title}</span>
        {props.detail && <span className={s.rowDetail}>{props.detail}</span>}
      </span>
      <Icon name={trailing} size={20} />
    </button>
  );
}

/** Before the text of a row: a person's initial, a tick or a clock. The words always say the same. */
export function Initial({ children, main, white }: { children: string; main?: boolean; white?: boolean }) {
  return <span aria-hidden="true" className={[s.initial, main ? s.initialMain : "", white ? s.initialWhite : ""].join(" ")}>{children}</span>;
}
export function Tick() {
  return <span aria-hidden="true" className={s.tick}><Icon name="check" size={18} /></span>;
}
/** In the place of a tick: it has changed. */
export function Edited() {
  return <span aria-hidden="true" className={[s.tick, s.edited].join(" ")}><Icon name="pencil" size={18} /></span>;
}
/** In the place of a tick: nothing was filled in. */
export function Empty() {
  return <span aria-hidden="true" className={[s.tick, s.empty].join(" ")}><Icon name="attention" size={18} /></span>;
}
/** `low` leaves the height of the row to its texts, as in «Tu cuenta». */
export function RowIcon({ name, low }: { name: IconName; low?: boolean }) {
  return <span aria-hidden="true" className={[s.rowIcon, low ? s.rowIconLow : ""].join(" ")}><Icon name={name} size={24} /></span>;
}

/** «3 de 4 al día», drawn. The text beside it says it. */
export function Segments({ done, total }: { done: number; total: number }) {
  return (
    <div className={s.segments} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => <span key={i} className={i < done ? s.segmentDone : undefined} />)}
    </div>
  );
}

export function Section(props: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={[s.section, props.className ?? ""].join(" ")}>
      <Title as="h2" size={27}>{props.title}</Title>
      {props.children}
    </section>
  );
}

/** An area of the server that did not answer: it is named, and never taken as «nothing pending». */
export function AreaFailed({ title, help, retry, busy }: { title: string; help?: string; retry: () => void; busy?: boolean }) {
  const t = useT();
  return (
    <section className={s.areaFailed} role="status">
      <div className={s.areaText}>
        <Icon name="attention" size={24} />
        <div className={s.grow}>
          <h2 className={s.areaTitle}>{title}</h2>
          {help && <p className={s.help}>{help}</p>}
        </div>
      </div>
      <Button kind="secondary" icon="reload" aria-busy={busy} onClick={retry}>{busy ? t("common.busy") : t("home.reload")}</Button>
    </section>
  );
}

/** Label and value, side by side while they fit. */
export function Pairs({ pairs }: { pairs: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className={s.pairs}>
      {pairs.map(([label, value]) => (
        <div key={label} className={s.pair}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
