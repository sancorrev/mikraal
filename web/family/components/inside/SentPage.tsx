"use client";

import { useEffect, useRef } from "react";
import { Button, Icon, type IconName } from "@/components/ui";
import { Title, Zone } from "./pieces";
import u from "./inside.module.css";
import s from "./blocks.module.css";

/** «Enviado»: something the group has to answer has reached it (28, 30 and 42). `long`, a word of the title fills the screen with big text. */
export function SentPage(props: { who: string; title: string; help: string; points: readonly { icon: IconName; text: string }[]; button: string; onButton: () => void; second?: { label: string; onPress: () => void }; long?: boolean }) {
  const title = useRef<HTMLElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus();
  }, []);
  return (
    <main className={u.page}>
      <Zone className={s.sentTop}>
        <div className={s.sentText}>
          <p className={s.who}>{props.who}</p>
          <Title as="h1" size={52} className={props.long ? s.long : undefined} ref={title} focusable>{props.title}</Title>
          <p>{props.help}</p>
        </div>
      </Zone>
      <div className={[u.sheet, s.sentSheet].join(" ")}>
        <ul className={s.lines}>
          {props.points.map(({ icon, text }) => <li key={text} className={s.line}><Icon name={icon} /><span>{text}</span></li>)}
        </ul>
      </div>
      <div className={s.sentFoot}>
        <Button center onClick={props.onButton}>{props.button}</Button>
        {props.second && <Button kind="quiet" center onClick={props.second.onPress}>{props.second.label}</Button>}
      </div>
    </main>
  );
}
