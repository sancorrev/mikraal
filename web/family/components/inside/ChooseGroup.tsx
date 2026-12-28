"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useT } from "@/components/Locale";
import { Icon, Notice } from "@/components/ui";
import { contextsApi } from "@/lib/contexts/client";
import type { MyContexts } from "@/lib/contexts/types";
import { errorMessage } from "@/lib/errors";
import { badge, shortName } from "@/lib/groups/names";
import type { InsideGroup } from "./InsideProvider";
import { Title, GroupMark, Zone } from "./pieces";
import s from "./inside.module.css";

/** Which group to open, only with more than one. A simple version: 23 is built in the next part. */
export function ChooseGroup({ groups, onChosen }: { groups: InsideGroup[]; onChosen: (contexts: MyContexts) => void }) {
  const t = useT();
  const busy = useRef(false);
  const [error, setError] = useState<MessageKey>();
  const choose = async (id: string) => {
    if (busy.current) return;
    busy.current = true;
    setError(undefined);
    try {
      onChosen(await contextsApi.activate(id));
    } catch (e) {
      setError(errorMessage(e));
    }
    busy.current = false;
  };
  return (
    <main className={s.page}>
      <Zone closed className={s.chooseTop} feather="choose">
        <GroupMark />
        <Title as="h1" size={52} className={s.toBottom}>{t("chooseGroup.title")}</Title>
      </Zone>
      <div className={[s.margin, s.chooseBody].join(" ")}>
        <ul className={s.cards}>
          {groups.map((g) => (
            <li key={g.id}>
              <button type="button" className={s.group} onClick={() => void choose(g.id)}>
                <span aria-hidden="true" className={s.number}>{badge(g.name)}</span>
                <Title as="span" size={27} className={s.grow}>{shortName(g.name)}</Title>
                <Icon name="chevronRight" size={20} />
              </button>
            </li>
          ))}
        </ul>
        {error && <Notice>{t(error)}</Notice>}
        <p className={s.help}>{t("chooseGroup.help")}</p>
      </div>
    </main>
  );
}
