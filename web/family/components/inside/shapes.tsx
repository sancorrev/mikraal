import type { ReactNode } from "react";
import s from "./shapes.module.css";

/** What is on its way, drawn with still blocks: the app only moves what the person touches. The words are said apart. */

const Shape = ({ className }: { className: string }) => <span className={className} />;

const LINES = [s.wide, s.wide, s.middle, s.wide, s.narrow];

const SHAPES = {
  /** A list: documents, people, questions. */
  rows: [s.row, s.row, s.row],
  /** One thing with what is to be done, and some lines below. */
  card: [s.card, s.middle, s.narrow],
  /** A text to read, and its two answers. */
  text: [...LINES, s.gap, ...LINES],
};
export type ShapeOf = keyof typeof SHAPES;

const Hidden = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div aria-hidden="true" className={[s.shapes, className].filter(Boolean).join(" ")}>{children}</div>
);

export const TitleShape = ({ onPurple }: { onPurple?: boolean }) => (
  <Hidden><Shape className={[s.title, onPurple ? s.onPurple : ""].join(" ")} /></Hidden>
);

export const Shapes = ({ like }: { like: ShapeOf }) => (
  <Hidden>
    {SHAPES[like].map((shape, i) => <Shape key={i} className={shape!} />)}
    {like === "text" && <span className={s.pair}><Shape className={s.answer!} /><Shape className={s.answer!} /></span>}
  </Hidden>
);

/** The first thing to do in Inicio, on the purple. */
export const FeaturedShape = () => (
  <Hidden className={s.featured}>
    <Shape className={[s.middle, s.onPurple].join(" ")} />
    <Shape className={[s.button, s.onPurple].join(" ")} />
  </Hidden>
);
