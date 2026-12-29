"use client";

import type { ReactNode } from "react";
import { useT } from "@/components/Locale";
import { shortName } from "@/lib/groups/names";
import { GroupMark, Zone } from "./pieces";
import { FeaturedShape, Shapes, TitleShape } from "./shapes";
import s from "./inside.module.css";

/** The two screens with a purple top, while they load: the same top, so nothing jumps when the answer comes. */

function PurpleTitle() {
  const t = useT();
  return (
    <div className={s.loadingTitle}>
      <TitleShape onPurple />
      <p role="status">{t("inside.loading")}</p>
    </div>
  );
}

/** 15 and 26. Without the group's name until it is known. */
export function HomeLoading({ group }: { group?: string }) {
  return (
    <>
      <Zone feather="pending" closed className={s.loadingHome}>
        <GroupMark name={group && shortName(group)} />
        <PurpleTitle />
        <FeaturedShape />
      </Zone>
      <div className={[s.margin, s.loadingBody].join(" ")}><Shapes like="rows" /></div>
    </>
  );
}

/** 16. `children`, the way back. */
export function RecordLoading({ children }: { children: ReactNode }) {
  return (
    <>
      <Zone feather="record" className={s.loadingRecord}>
        {children}
        <PurpleTitle />
      </Zone>
      <div className={s.sheet}><Shapes like="card" /></div>
    </>
  );
}
