"use client";

import Link from "next/link";
import { useInside } from "@/components/inside/InsideProvider";
import { GroupMark } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { FeatherTrio, Icon } from "@/components/ui";
import { shortName } from "@/lib/groups/names";
import u from "@/components/inside/inside.module.css";

/** Which group this is about; with more than one, also the way to change it. */
export function GroupTop({ onPurple }: { onPurple?: boolean }) {
  const t = useT();
  const { group, groups } = useInside();
  const name = group && shortName(group.name);
  if (groups.length < 2) return <GroupMark onLight={!onPurple} name={name} />;
  return (
    <Link href="/familia/grupo" className={u.otherGroup}>
      <FeatherTrio className={u.markIcon} color="var(--color-morado)" />
      <span className={u.grow}>{name}</span>
      <span className={u.otherGroupAction}>{t("family.change")}<Icon name="swap" size={20} /></span>
    </Link>
  );
}
