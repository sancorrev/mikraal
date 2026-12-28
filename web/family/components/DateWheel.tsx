"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type Ref } from "react";
import { daysInMonth, withParts, type DateParts } from "@mikraal/common/enrollment";
import s from "../app/solicitud/application.module.css";

const SETTLE_MS = 140;

/** The rows grow with the text (they are in rem), so their height is read, not assumed. */
const rowHeight = (scroller: HTMLElement | null) =>
  (scroller?.firstElementChild as HTMLElement | null)?.getBoundingClientRect().height || 54;

const reduceMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * One column of the wheel. It is dragged and stops on a value (native scrolling with snap, and the mouse
 * drags it too), or a value is touched. For screen readers and the keyboard it is a native slider over the
 * column, so VoiceOver and TalkBack change it with their adjust gestures and the keyboard with the arrows.
 */
function Column<T extends number>(props: {
  label: string;
  values: readonly T[];
  value: T;
  text: (value: T) => string;
  /** What screen readers say, if not the text shown. */
  valueText?: (value: T) => string;
  /** How much a value's text shrinks to fit the column (1, all of it). */
  fit?: (value: T) => number;
  align: "start" | "center" | "end";
  onChange: (value: T) => void;
  columnRef?: Ref<HTMLDivElement>;
}) {
  const { values, value, onChange } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const index = Math.max(0, values.indexOf(value));
  const [center, setCenter] = useState(index);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const drag = useRef<{ y: number; top: number; moved: boolean; id: number }>(undefined);
  const mounted = useRef(false);
  // Where the wheel is scrolling by itself, after the value changed: its scrolling does not change the value.
  const target = useRef<number>(undefined);
  const [dragging, setDragging] = useState(false);

  const clampIndex = useCallback((i: number) => Math.min(values.length - 1, Math.max(0, i)), [values.length]);

  const scrollToIndex = useCallback((i: number, smooth: boolean) => {
    const el = scroller.current;
    if (!el) return;
    target.current = i;
    el.scrollTo({ top: i * rowHeight(el), behavior: smooth && !reduceMotion() ? "smooth" : "instant" });
  }, []);

  /** A finger, the mouse or a wheel takes the column: from here its scrolling is the person's. */
  const takeOver = () => {
    target.current = undefined;
  };

  // The value changed from outside (the slider, or a day that no longer fits the month): move there.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || drag.current) return;
    if (Math.abs(el.scrollTop - index * rowHeight(el)) > 1) scrollToIndex(index, mounted.current);
    setCenter(index);
    mounted.current = true;
  }, [index, scrollToIndex]);

  // The text size changed (and with it the rows): back to the value.
  const latest = useRef(index);
  latest.current = index;
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (!drag.current && Math.abs(el.scrollTop - latest.current * rowHeight(el)) > 1) scrollToIndex(latest.current, false);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [scrollToIndex]);

  const commit = useCallback(() => {
    const el = scroller.current;
    if (!el || drag.current) return;
    const row = rowHeight(el);
    const i = clampIndex(Math.round(el.scrollTop / row));
    // Scrolling by itself towards a value already chosen (with the keyboard, a touch on a value, or a day
    // that no longer fits): halfway it would choose another one.
    if (target.current !== undefined) {
      if (i === target.current && Math.abs(el.scrollTop - i * row) < 2) target.current = undefined;
      return;
    }
    const next = values[i];
    if (next !== undefined && next !== value) onChange(next);
  }, [clampIndex, values, value, onChange]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    setCenter(clampIndex(Math.round(el.scrollTop / rowHeight(el))));
    clearTimeout(settle.current);
    settle.current = setTimeout(commit, SETTLE_MS);
  };

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onEnd = () => {
      clearTimeout(settle.current);
      commit();
    };
    el.addEventListener("scrollend", onEnd);
    return () => el.removeEventListener("scrollend", onEnd);
  }, [commit]);

  useEffect(() => () => clearTimeout(settle.current), []);

  // Touch scrolls natively. The mouse drags by hand, without snap until it lets go.
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    takeOver();
    if (e.pointerType !== "mouse" || e.button !== 0 || !scroller.current) return;
    drag.current = { y: e.clientY, top: scroller.current.scrollTop, moved: false, id: e.pointerId };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current, el = scroller.current;
    if (!d || !el) return;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dy) < 4) return;
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
      el.setPointerCapture(d.id);
    }
    el.scrollTop = d.top - dy;
  };
  const onPointerUp = () => {
    const d = drag.current, el = scroller.current;
    drag.current = undefined;
    if (!d || !el || !d.moved) return;
    setDragging(false);
    if (el.hasPointerCapture(d.id)) el.releasePointerCapture(d.id);
    const i = clampIndex(Math.round(el.scrollTop / rowHeight(el)));
    choose(i);
  };

  /** A value chosen by touching it or letting go of the mouse: it is the value now, and the wheel goes there. */
  const choose = (i: number) => {
    const next = values[i];
    if (next !== undefined && next !== value) onChange(next);
    requestAnimationFrame(() => scrollToIndex(i, true));
  };

  const alignClass = { start: s.alignStart, center: s.alignCenter, end: s.alignEnd }[props.align];
  return (
    <div ref={props.columnRef} className={s.column}>
      <input
        type="range"
        className={s.adjust}
        aria-label={props.label}
        aria-valuetext={(props.valueText ?? props.text)(value)}
        min={0}
        max={values.length - 1}
        step={1}
        value={index}
        onChange={(e) => {
          const next = values[clampIndex(Number(e.target.value))];
          if (next !== undefined) onChange(next);
        }}
      />
      <div
        ref={scroller}
        aria-hidden="true"
        // Chromium lets the keyboard stop on a scroller: the slider above is the one for the keyboard.
        tabIndex={-1}
        className={[s.scroller, dragging ? s.dragging : ""].join(" ")}
        onScroll={onScroll}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onTouchStart={takeOver}
        onWheel={takeOver}
      >
        {values.map((v, i) => (
          <div
            key={v}
            className={[s.row, alignClass].join(" ")}
            data-distance={Math.min(Math.abs(i - center), 2)}
            data-side={i < center ? "above" : "below"}
            data-value={v}
            style={props.fit && props.fit(v) < 1 ? ({ "--fit": props.fit(v) } as CSSProperties) : undefined}
            onClick={() => {
              if (!dragging) choose(i);
            }}
          >
            {props.text(v)}
          </div>
        ))}
      </div>
    </div>
  );
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const months = range(1, 12);

interface MonthFit {
  short: boolean;
  scale: number;
}
const FIT: MonthFit = { short: false, scale: 1 };
const ALL_FIT = months.map(() => FIT);
/**
 * Below this, the chosen name would be smaller than its neighbours (20 against 30) and would no longer look
 * chosen: the short one instead.
 */
const MIN_SCALE = 2 / 3;

/** 10 · day, month and year. The days fit the month and the year. */
export function DateWheel(props: {
  value: DateParts;
  onChange: (value: DateParts) => void;
  years: { from: number; to: number };
  labels: { day: string; month: string; year: string };
  /** The month's name, long («septiembre») or short («sept»): the long one is always what is read aloud. */
  monthName: (month: number, width?: "long" | "short") => string;
}) {
  const { value, onChange, monthName } = props;
  const days = range(1, daysInMonth(value.year, value.month));
  const years = range(props.years.from, props.years.to);

  // A month that does not fit its column («septiembre» on a narrow phone, several with big text) shrinks just
  // enough, as the platforms' wheels do; if it would have to shrink too much, its short name («sept»).
  const wheel = useRef<HTMLDivElement>(null);
  const monthColumn = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState<readonly MonthFit[]>(ALL_FIT);
  useLayoutEffect(() => {
    const column = monthColumn.current, measure = probe.current;
    if (!column || !measure) return;
    const widthOf = (text: string) => {
      measure.textContent = text;
      return measure.getBoundingClientRect().width;
    };
    const check = () => {
      const room = column.clientWidth - 2;
      const next = months.map((m): MonthFit => {
        const scale = room / widthOf(monthName(m));
        if (scale >= 1) return FIT;
        if (scale >= MIN_SCALE) return { short: false, scale: Math.floor(scale * 100) / 100 };
        return { short: true, scale: Math.min(1, Math.floor((room / widthOf(monthName(m, "short"))) * 100) / 100) };
      });
      setFits((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    check();
    // The column's width, and the text size (the wheel's height follows it).
    const observer = new ResizeObserver(check);
    observer.observe(column);
    if (wheel.current) observer.observe(wheel.current);
    return () => observer.disconnect();
  }, [monthName]);

  return (
    <div ref={wheel} className={s.wheel}>
      <span aria-hidden="true" className={s.band} />
      <span ref={probe} aria-hidden="true" className={[s.row, s.probe].join(" ")} data-distance="0" />
      <div className={s.columns}>
        <Column label={props.labels.day} values={days} value={value.day} text={String} align="start" onChange={(day) => onChange({ ...value, day })} />
        <Column
          label={props.labels.month}
          values={months}
          value={value.month}
          text={(m) => (fits[m - 1]?.short ? monthName(m, "short") : monthName(m))}
          valueText={(m) => monthName(m)}
          fit={(m) => fits[m - 1]?.scale ?? 1}
          align="center"
          onChange={(month) => onChange(withParts(value, { month }))}
          columnRef={monthColumn}
        />
        <Column label={props.labels.year} values={years} value={value.year} text={String} align="end" onChange={(year) => onChange(withParts(value, { year }))} />
      </div>
    </div>
  );
}
