"use client";

import { useOnline } from "@/components/Screen";
import { useLocale, useT } from "@/components/Locale";
import { Button, Notice } from "@/components/ui";
import { timeOfDay } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import type { MessageKey } from "@mikraal/common/i18n";
import { type ShapeOf, Shapes, TitleShape } from "./shapes";
import s from "./inside.module.css";

/** While something loads: the place of what will be there. `untitled`, if the screen already has its title. */
export function Loading({ like = "rows", untitled = false }: { like?: ShapeOf; untitled?: boolean }) {
  const t = useT();
  return (
    <div className={s.state}>
      {!untitled && <TitleShape />}
      <p role="status">{t("inside.loading")}</p>
      <Shapes like={like} />
    </div>
  );
}

/** It could not load. `messages` says what some errors mean on this screen. */
export function LoadFailed(props: { error: unknown; retry: () => void; messages?: Partial<Record<string, MessageKey>> }) {
  const t = useT();
  const own = props.error instanceof ApiError ? props.messages?.[props.error.code] : undefined;
  return (
    <div className={s.state}>
      <Notice>{t(own ?? errorMessage(props.error))}</Notice>
      {!own && <Button kind="secondary" icon="reload" onClick={props.retry}>{t("home.reload")}</Button>}
    </div>
  );
}

/** What is on screen may be old: there is no connection, or the last time it could not load. It goes first, to be seen without scrolling. */
export function Staleness({ at, error }: { at?: string; error?: unknown }) {
  const t = useT();
  const locale = useLocale();
  const online = useOnline();
  const offline = !online || (error instanceof ApiError && error.code === "offline");
  if (!offline && error === undefined) return null;
  const key = !at ? "inside.offlineShort" : offline ? "inside.offline" : "inside.stale";
  return (
    <Notice>{t(key, at ? { time: timeOfDay(locale, at) } : undefined)}</Notice>
  );
}
