"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { LeafCorner } from "./LeafCorner";
import { useT } from "./Locale";
import { Notice } from "./ui";
import s from "./screen.module.css";

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

/**
 * A screen of the app: what scrolls on top, and the main action fixed at the bottom, above the system bar
 * and the keyboard. The action gets a white background only when content passes under it.
 * Offline, it says so above the action.
 */
export function Screen(props: {
  header?: ReactNode;
  children: ReactNode;
  actions: ReactNode;
  /** Pale leaves in what is left empty above the actions, for a screen that only says or asks one thing. */
  foot?: boolean;
  /** Gap between the blocks, as in each screen's source. */
  gap?: number;
  /** Purple top with a white panel (02, 07). */
  hero?: ReactNode;
  /** A full-width block above the content, as the search of 06. */
  top?: ReactNode;
  onSubmit?: () => void;
  /** Another look for the bottom, as the purple panel of 10. */
  footerClassName?: string;
  /** What it says without a connection, if it is not a form to go on writing. */
  offlineMessage?: MessageKey;
}) {
  const t = useT();
  const online = useOnline();
  const footer = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const [covering, setCovering] = useState(false);

  useEffect(() => {
    const check = () => {
      if (!footer.current || !end.current) return;
      setCovering(end.current.getBoundingClientRect().top > footer.current.getBoundingClientRect().top + 1);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(document.body);
    window.addEventListener("scroll", check, { passive: true });
    window.visualViewport?.addEventListener("resize", check);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", check);
      window.visualViewport?.removeEventListener("resize", check);
    };
  }, []);

  const body = (
    <>
      {props.top}
      <div className={[s.content, props.top ? s.afterTop : ""].join(" ")} style={{ gap: props.gap }}>
        {props.header && <div className={s.header}>{props.header}</div>}
        {props.children}
        <div ref={end} aria-hidden="true" />
      </div>
      {props.foot && <div className={s.foot}><LeafCorner onLight /></div>}
      <div ref={footer} className={[s.footer, covering ? s.covering : "", props.footerClassName ?? ""].join(" ")}>
        {!online && <Notice>{t(props.offlineMessage ?? "common.offline")}</Notice>}
        {props.actions}
      </div>
    </>
  );

  const Inner = props.onSubmit ? "form" : "div";
  const formProps = props.onSubmit
    ? {
        noValidate: true,
        onSubmit: (e: React.FormEvent) => {
          e.preventDefault();
          props.onSubmit?.();
        },
      }
    : {};

  return (
    <main className={[s.screen, props.hero ? s.withHero : ""].join(" ")}>
      {props.hero ? (
        <>
          <div className={s.hero}>{props.hero}</div>
          <Inner className={[s.body, s.panel].join(" ")} {...formProps}>{body}</Inner>
        </>
      ) : (
        <Inner className={s.body} {...formProps}>{body}</Inner>
      )}
    </main>
  );
}
