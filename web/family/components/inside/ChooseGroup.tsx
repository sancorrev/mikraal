"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useT } from "@/components/Locale";
import { useOnline } from "@/components/Screen";
import { Icon, Notice } from "@/components/ui";
import { contextsApi } from "@/lib/contexts/client";
import type { MyContexts } from "@/lib/contexts/types";
import { errorMessage } from "@/lib/errors";
import { badge, shortName } from "@/lib/groups/names";
import { CloseLink } from "./CloseLink";
import type { InsideGroup } from "./InsideProvider";
import { Title, GroupMark, Zone } from "./pieces";
import s from "./inside.module.css";

interface Changing {
  /** The one open now: pressing it only closes. */
  open: InsideGroup;
  onClose: () => void;
}

/** 23 · Which group to open, only with more than one: on entering, or changing it from Familia. */
export function ChooseGroup(props: { groups: InsideGroup[]; changing?: Changing; onChosen: (contexts: MyContexts) => void }) {
  const { groups, changing } = props;
  const t = useT();
  const online = useOnline();
  const busy = useRef(false);
  const [opening, setOpening] = useState<string>();
  const [error, setError] = useState<MessageKey>();
  const choose = async (id: string) => {
    if (busy.current) return;
    if (id === changing?.open.id) return changing.onClose();
    busy.current = true;
    setOpening(id);
    setError(undefined);
    try {
      props.onChosen(await contextsApi.activate(id));
    } catch (e) {
      setError(errorMessage(e));
      setOpening(undefined);
      busy.current = false;
    }
  };
  return (
    <main className={s.page}>
      <Zone closed className={s.chooseTop} feather="choose">
        {changing ? <CloseLink href="/familia" onLight /> : <GroupMark />}
        <Title as="h1" size={52} className={s.toBottom}>{t("chooseGroup.title")}</Title>
      </Zone>
      <div className={[s.margin, s.chooseBody].join(" ")}>
        <ul className={s.cards}>
          {groups.map((g) => {
            const isOpen = g.id === changing?.open.id;
            const note = isOpen ? t("chooseGroup.open") : opening === g.id && t("common.busy");
            return (
              <li key={g.id}>
                <button type="button" className={s.group} aria-current={isOpen ? "true" : undefined} aria-busy={opening === g.id} onClick={() => void choose(g.id)}>
                  <span aria-hidden="true" className={[s.number, isOpen || !changing ? s.numberMain : ""].join(" ")}>{badge(g.name)}</span>
                  <span className={s.grow}>
                    <Title as="span" size={27}>{shortName(g.name)}</Title>
                    {note && <span className={s.openNow}>{note}</span>}
                  </span>
                  <Icon name={isOpen ? "check" : "chevronRight"} size={isOpen ? 22 : 20} />
                </button>
              </li>
            );
          })}
        </ul>
        {(!online || error) && <Notice>{t(online && error ? error : "errors.offline")}</Notice>}
        <p className={s.help}>{t("chooseGroup.help")}</p>
      </div>
    </main>
  );
}
