"use client";

import { useEffect, type ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { CloseLink } from "@/components/inside/CloseLink";
import { Title } from "@/components/inside/pieces";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useUnread } from "@/components/inside/Unread";
import { useLoaded } from "@/components/inside/useLoaded";
import { useOnline } from "@/components/Screen";
import { useT } from "@/components/Locale";
import { paragraphsOf } from "@/lib/notices/describe";
import { NOTICES } from "@/lib/notices/places";
import u from "@/components/inside/inside.module.css";
import s from "./notices.module.css";

/** What the group wrote, opened. The screen of a notice and of an announcement: only the way back, and to read. */
export function Reading({ where, busy, children }: { where: MessageKey; busy?: boolean; children: ReactNode }) {
  const t = useT();
  return (
    <main className={u.page} aria-busy={busy}>
      <div className={[u.margin, s.detail].join(" ")}>
        <div className={s.where}>
          <CloseLink href={NOTICES} back label="notices.back" />
          <p className={s.whereText}>{t(where)}</p>
        </div>
        {children}
      </div>
    </main>
  );
}

export const Heading = ({ title, under }: { title: string; under: string }) => (
  <div className={s.heading}>
    <Title as="h1" size={44}>{title}</Title>
    <p className={s.under}>{under}</p>
  </div>
);

/** A person wrote it: it is painted as text, whatever it says. */
export const Text = ({ children }: { children: string }) => (
  <div className={s.text}>{paragraphsOf(children).map((p, i) => <p key={i}>{p}</p>)}</div>
);

interface Readable {
  id: string;
  read: boolean;
}

/**
 * One of them, only while it is on screen. Seeing it here is reading it, and it is told once. `counts` if it was in the
 * number of the bar.
 */
export function useReading<X extends Readable>(id: string, api: { view: (id: string) => Promise<X>; read: (id: string) => Promise<X> }, counts: (item: X) => boolean) {
  const loaded = useLoaded(id, () => api.view(id), { forget: true });
  const online = useOnline();
  const { oneLess } = useUnread();
  const { data, replace } = loaded;
  const unread = data && !data.read ? data : undefined;
  useEffect(() => {
    if (!unread || !online) return;
    let live = true;
    // If it cannot be told, it stays as not read: the text is on screen all the same.
    api.read(unread.id).then((read) => {
      if (counts(unread)) oneLess();
      if (live) replace(read);
    }, () => undefined);
    return () => {
      live = false;
    };
  }, [unread, online, api, counts, oneLess, replace]);
  return loaded;
}

export function NotRead({ loaded, gone }: { loaded: { error?: unknown; loading: boolean; reload: () => void }; gone: MessageKey }) {
  return loaded.error === undefined || loaded.loading ? <Loading like="card" /> : <LoadFailed error={loaded.error} retry={loaded.reload} messages={{ "not-found": gone }} />;
}
