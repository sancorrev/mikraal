import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import s from "./ui.module.css";

/** Stroke icons of the design (24 units, stroke 1.75), with the path data from docs/diseno/app/fuente. */
const ICONS = {
  arrowRight: ["M5 12h14", "m12 5 7 7-7 7"],
  chevronLeft: ["m15 18-6-6 6-6"],
  check: ["M20 6 9 17l-5-5"],
  plus: ["M5 12h14", "M12 5v14"],
  pencil: [
    "M12 20h9",
    "M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z",
  ],
  eye: [
    "M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0",
    "M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6",
  ],
  alert: ["M12 8v4", "M12 16h.01", "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18"],
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className={s.icon}>
      {ICONS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

type Kind = "primary" | "secondary" | "text" | "disabled";

interface ButtonContent {
  children: ReactNode;
  kind?: Kind;
  /** Plain arrow at the right, as in the steps. */
  arrow?: boolean;
  /** Dark square with the arrow at the right, as on the welcome screen. */
  block?: boolean;
  icon?: IconName;
}

function classes({ kind = "primary", block }: ButtonContent) {
  return [s.button, s[kind], block ? s.withBlock : ""].join(" ");
}

function Inner({ children, arrow, block, icon }: ButtonContent) {
  return (
    <>
      {icon && <Icon name={icon} />}
      <span className={s.label}>{children}</span>
      {arrow && <Icon name="arrowRight" />}
      {block && <span aria-hidden="true" className={s.block}><Icon name="arrowRight" /></span>}
    </>
  );
}

export function Button(props: ButtonContent & Omit<ComponentProps<"button">, "children">) {
  const { children, kind = "primary", arrow, block, icon, ...rest } = props;
  return (
    <button type="button" className={classes({ children, kind, block })} disabled={kind === "disabled"} {...rest}>
      <Inner {...{ children, arrow, block, icon }} />
    </button>
  );
}

export function ButtonLink(props: ButtonContent & { href: string }) {
  const { href, ...content } = props;
  return (
    <Link href={href} className={classes(content)}>
      <Inner {...content} />
    </Link>
  );
}

export function Headline({ children, className, style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return <h1 className={[s.headline, className].filter(Boolean).join(" ")} style={style}>{children}</h1>;
}

export function Subtitle({ children }: { children: ReactNode }) {
  return <p className={s.subtitle}>{children}</p>;
}

export function StepBar({ step, total }: { step: number; total: number }) {
  return (
    <div role="img" aria-label={`Paso ${step} de ${total}`} className={s.steps}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={[s.step, i < step ? s.stepDone : ""].join(" ")} />
      ))}
    </div>
  );
}

export function SquareLink({ href, label, icon = "chevronLeft" }: { href: string; label: string; icon?: IconName }) {
  return (
    <Link href={href} aria-label={label} className={s.square}>
      <Icon name={icon} />
    </Link>
  );
}

export function SquareButton({ label, icon, small, onClick }: { label: string; icon: IconName; small?: boolean; onClick?: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className={[s.square, small ? s.squareSmall : ""].join(" ")}>
      <Icon name={icon} size={small ? 20 : 22} />
    </button>
  );
}

export function Panel({ children, style }: { children: ReactNode; style?: React.CSSProperties }) {
  return <div className={s.panel} style={style}>{children}</div>;
}

export function PersonRow(props: { initials: string; name: string; detail: string; main?: boolean; edit?: ReactNode }) {
  return (
    <div className={s.person}>
      <span aria-hidden="true" className={[s.initials, props.main ? s.initialsMain : ""].join(" ")}>{props.initials}</span>
      <span className={s.personText}>
        <span className={s.personName}>{props.name}</span>
        <span className={s.help}>{props.detail}</span>
      </span>
      {props.edit}
    </div>
  );
}

/** The big feather, cut by its container. Decorative. Never behind text under 24. */
export function Feather({ style }: { style?: React.CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/pluma.svg" alt="" aria-hidden="true" className={s.feather} style={style} />;
}

export { s as uiStyles };
