import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import s from "./ui.module.css";

/** Stroke icons of the design (24 units, stroke 1.75), with the path data from docs/diseno/app/fuente. */
const ICONS = {
  arrowRight: ["M5 12h14", "m12 5 7 7-7 7"],
  arrowUp: ["m5 12 7-7 7 7", "M12 19V5"],
  arrowDown: ["M12 5v14", "m19 12-7 7-7-7"],
  chevronLeft: ["m15 18-6-6 6-6"],
  chevronRight: ["m9 18 6-6-6-6"],
  check: ["M20 6 9 17l-5-5"],
  close: ["M18 6 6 18", "m6 6 12 12"],
  plus: ["M5 12h14", "M12 5v14"],
  pencil: [
    "M12 20h9",
    "M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z",
  ],
  eye: [
    "M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0",
    "M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6",
  ],
  home: [
    "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8",
    "M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  ],
  people: [
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",
    "M9 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8",
    "M22 21v-2a4 4 0 0 0-3-3.87",
    "M16 3.13a4 4 0 0 1 0 7.75",
  ],
  person: ["M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2", "M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8"],
  lock: ["M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z", "M7 11V7a5 5 0 0 1 10 0v4"],
  signOut: ["M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", "m16 17 5-5-5-5", "M21 12H9"],
  swap: ["m16 3 4 4-4 4", "M20 7H4", "m8 21-4-4 4-4", "M4 17h16"],
  clock: ["M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20", "M12 6v6l4 2"],
  calendar: ["M8 2v4", "M16 2v4", "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "M3 10h18"],
  reload: ["M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8", "M21 3v5h-5"],
  download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "m7 10 5 5 5-5", "M12 15V3"],
  attention: ["M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20", "M12 8v4", "M12 16h.01"],
  alert: ["M12 8v4", "M12 16h.01", "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18"],
  document: ["M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z", "M14 2v4a2 2 0 0 0 2 2h4"],
  bell: ["M10.268 21a2 2 0 0 0 3.464 0", "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"],
  mail: ["M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"],
  phone: ["M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z", "M12 18h.01"],
  share: ["M12 2v13", "m16 6-4-4-4 4", "M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"],
  addToHome: ["M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z", "M8 12h8", "M12 8v8"],
  megaphone: ["m3 11 18-5v12L3 14v-3z", "M11.6 16.8a3 3 0 1 1-5.8-1.6"],
  search: ["M11 3a8 8 0 1 0 0 16 8 8 0 1 0 0-16", "m21 21-4.3-4.3"],
  qr: [
    "M4 3h3a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z",
    "M17 3h3a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z",
    "M4 16h3a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z",
    "M21 16h-3a2 2 0 0 0-2 2v3", "M21 21v.01", "M12 7v3a2 2 0 0 1-2 2H7", "M3 12h.01", "M12 3h.01",
    "M12 16v.01", "M16 12h1", "M21 12v.01", "M12 21v-1",
  ],
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className={s.icon}>
      {ICONS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

type Kind = "primary" | "secondary" | "quiet" | "text" | "disabled" | "white";

interface ButtonContent {
  children: ReactNode;
  kind?: Kind;
  /** Plain arrow at the right, as in the steps. */
  arrow?: boolean;
  /** Another icon at the right instead of the arrow, as the pencil of «Firmar». */
  trailing?: IconName;
  /** Dark square with the arrow at the right, as on the welcome screen. */
  block?: boolean;
  icon?: IconName;
  /** Text in the middle, without arrow (04). */
  center?: boolean;
}

function classes({ kind = "primary", block, center, arrow, trailing }: ButtonContent) {
  return [s.button, s[kind], block ? s.withBlock : "", center ? s.center : "", arrow || trailing ? s.spread : ""].filter(Boolean).join(" ");
}

function Inner({ children, arrow, trailing, block, icon }: ButtonContent) {
  return (
    <>
      {icon && <Icon name={icon} />}
      <span className={s.label}>{children}</span>
      {arrow && <Icon name="arrowRight" />}
      {trailing && <Icon name={trailing} />}
      {block && <span aria-hidden="true" className={s.block}><Icon name="arrowRight" /></span>}
    </>
  );
}

export function Button(props: ButtonContent & Omit<ComponentProps<"button">, "children">) {
  const { children, kind = "primary", arrow, trailing, block, icon, center, ...rest } = props;
  return (
    <button type="button" className={classes({ children, kind, block, center, arrow, trailing })} disabled={kind === "disabled"} {...rest}>
      <Inner {...{ children, arrow, trailing, block, icon }} />
    </button>
  );
}

export function ButtonLink(props: ButtonContent & { href: string; onClick?: ComponentProps<typeof Link>["onClick"] }) {
  const { href, onClick, ...content } = props;
  return (
    <Link href={href} onClick={onClick} className={classes(content)}>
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

/** `label` is the catalogue's «Paso {step} de {total}». */
export function StepBar({ step, total, label }: { step: number; total: number; label: string }) {
  return (
    <div role="img" aria-label={label} className={s.steps}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={[s.step, i < step ? s.stepDone : ""].join(" ")} />
      ))}
    </div>
  );
}

export function SquareLink(props: { href: string; label: string; icon?: IconName; onLight?: boolean }) {
  const { href, label, icon = "chevronLeft", onLight } = props;
  return (
    <Link href={href} aria-label={label} className={[s.square, onLight ? s.squareWhite : ""].join(" ")}>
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

const FEATHER_PATHS = [
  "M50 6 C58 7 64.5 16 65 28 C65.6 44 61 62 51.3 77 L51.3 16 Z",
  "M50 6 C42 7 36 17 36 32 C36 48 41 63 48.7 77 L48.7 16 Z",
];

/** The big feather of docs/diseno/app/pluma.svg, cut by its container. Decorative. Never behind text under 24. */
export function Feather({ color = "var(--color-morado-claro)", className, style }: { color?: string; className?: string; style?: React.CSSProperties }) {
  return (
    <svg aria-hidden="true" viewBox="34 4 33 94" preserveAspectRatio="none" className={[s.feather, className].filter(Boolean).join(" ")} style={style}>
      <g fill={color}>
        {FEATHER_PATHS.map((d) => <path key={d} d={d} />)}
        <path d="M50 74 V95" fill="none" stroke={color} strokeWidth={4} strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** The three feathers of docs/diseno/logos/mikraal-simbolo-morado.svg, from the front one to the back one. */
const MARK_PATHS = [
  "M17.87 14.86C13.74 37.35 21.67 65.59 28.24 87.2C28.44 87.85 28.82 87.94 29.25 87.42C48.28 64.01 57.52 23.74 19.13 14.04C18.49 13.88 18.01 14.2 17.87 14.86Z",
  "M48.99 44.88C49.28 59.23 42.83 74.44 34.54 85.92C34.15 86.46 34.31 86.65 34.96 86.44C59.74 78.09 82.64 55.65 62.06 29.9C61.62 29.38 61.05 29.33 60.56 29.78C56.32 33.69 52.75 38.13 49.55 42.92C49.18 43.47 48.97 44.22 48.99 44.88Z",
  "M66.28 69.32C58.67 79.21 46.4 86.29 34.63 90C33.99 90.21 33.99 90.46 34.61 90.68C56.16 97.99 83.49 94.64 83.27 66.13C83.25 65.45 82.83 65.06 82.17 65.11C77.28 65.52 72.6 66.61 67.94 68.12C67.31 68.33 66.68 68.78 66.28 69.32Z",
];

/** Front to back, by what is behind the mark. The last two are an ornament: big, cut by the edge and quieter. */
const MARK_TONES = {
  light: ["morado", "morado-claro", "morado-suave"],
  purple: ["blanco", "lila", "morado-suave"],
  ornament: ["morado-suave", "morado-claro", "morado-claro"],
  quietOrnament: ["morado-claro", "morado-claro", "morado-claro"],
} as const;

/** The mark of mikraal: three feathers from one point, each one in its tone. */
export function FeatherTrio({ className, on }: { className?: string; on: keyof typeof MARK_TONES }) {
  return (
    <svg aria-hidden="true" viewBox="9 13 82 82" className={[s.feather, className].filter(Boolean).join(" ")}>
      {MARK_PATHS.map((d, i) => <path key={d} d={d} fill={`var(--color-${MARK_TONES[on][i]})`} />)}
    </svg>
  );
}

/** A message for the person: an icon and text in `tinta`. Announced by screen readers when it appears. */
export function Notice({ children, id, live = true }: { children: ReactNode; id?: string; live?: boolean }) {
  return (
    <p id={id} role={live ? "alert" : undefined} className={s.errorText}>
      <Icon name="alert" size={20} />
      <span>{children}</span>
    </p>
  );
}

export { s as uiStyles };
