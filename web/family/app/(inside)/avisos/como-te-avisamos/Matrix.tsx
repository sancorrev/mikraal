"use client";

import { Fragment, useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useT } from "@/components/Locale";
import { Icon, type IconName, Notice } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { preferencesApi } from "@/lib/notifications/client";
import { mustKeep, topicHelp, topicTitle } from "@/lib/notifications/describe";
import type { Channel, Preference, Topic } from "@/lib/notifications/types";
import s from "./notifications.module.css";

const CHANNELS: readonly { channel: Channel; label: MessageKey; icon: IconName }[] = [
  { channel: "push", label: "notifications.push", icon: "phone" },
  { channel: "email", label: "notifications.channelEmail", icon: "mail" },
];

/**
 * By type and by channel, saved with each press. They go one after another, each with what its row says then, and what
 * the server answers at the end is what stays. If one fails, what the server has comes back on screen.
 */
export function Matrix(props: { preferences: readonly Preference[]; onlyMe: boolean; online: boolean; onSaved: (saved: Preference[]) => void; onFailed: () => void }) {
  const { preferences, onlyMe, online } = props;
  const t = useT();
  const [changed, setChanged] = useState<Preference[]>();
  const [keep, setKeep] = useState<{ topic: Topic; message: MessageKey }>();
  const [error, setError] = useState<MessageKey>();
  const latest = useRef<Preference[]>(undefined);
  const queue = useRef(Promise.resolve());
  const left = useRef(0);
  const shown = changed ?? preferences;

  const show = (now: Preference[] | undefined) => {
    latest.current = now;
    setChanged(now);
  };
  const save = async (next: Preference) => {
    let done: (() => void) | undefined;
    try {
      const saved = await preferencesApi.save(next);
      done = () => props.onSaved(saved);
    } catch (e) {
      setError(errorMessage(e));
      done = props.onFailed;
    }
    if (--left.current > 0) return;
    show(undefined);
    done();
  };
  const press = (topic: Topic, channel: Channel) => {
    const now = latest.current ?? [...preferences];
    const next = now.map((p) => (p.type === topic ? { ...p, [channel]: !p[channel] } : p));
    const row = next.find((p) => p.type === topic)!;
    const message = mustKeep(row, channel);
    setError(undefined);
    setKeep(message && { topic, message });
    if (message) return;
    show(next);
    left.current++;
    queue.current = queue.current.then(() => save(row));
  };

  return (
    <>
      {error && <Notice>{t(error)}</Notice>}
      <div className={s.matrix}>
        <span className={s.corner} />
        {CHANNELS.map(({ channel, label, icon }) => <span key={channel} aria-hidden="true" className={s.channel}><Icon name={icon} />{t(label)}</span>)}
        {shown.map((p) => {
          const topic = t(topicTitle(p.type, onlyMe));
          return (
            <Fragment key={p.type}>
              <div className={s.topic}>
                <h2>{topic}</h2>
                <p className={s.help}>{t(topicHelp(p.type, onlyMe))}</p>
              </div>
              {CHANNELS.map(({ channel, label }) => (
                <button
                  key={channel}
                  type="button"
                  role="checkbox"
                  aria-checked={p[channel]}
                  aria-label={t("notifications.of", { topic, channel: t(label) })}
                  aria-disabled={!online || undefined}
                  className={s.touch}
                  onClick={() => online && press(p.type, channel)}
                >
                  <span aria-hidden="true" className={s.box}><Icon name="check" size={20} /></span>
                  <span className={s.word}>{t(label)}</span>
                </button>
              ))}
              {keep?.topic === p.type && <p className={s.keep} role="status"><Icon name="attention" size={20} /><span>{t(keep.message)}</span></p>}
            </Fragment>
          );
        })}
      </div>
    </>
  );
}
