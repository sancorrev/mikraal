"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { type InsideGroup, useInside } from "@/components/inside/InsideProvider";
import { GroupMark, Title } from "@/components/inside/pieces";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, ButtonLink, Notice } from "@/components/ui";
import { contextsApi } from "@/lib/contexts/client";
import { errorMessage } from "@/lib/errors";
import { shortName } from "@/lib/groups/names";
import { type Opened, placeOf, readOpened } from "@/lib/notifications/open";
import u from "@/components/inside/inside.module.css";

/**
 * Where a notification opens: it takes the person to its screen. If it is of another of their groups, it says so and
 * changes only when they press. Nothing of this page stays in the history.
 */
export function Open() {
  const { group, groups } = useInside();
  const [opened] = useState(() => readOpened(location.hash));
  // An application may be to a group where the person is not yet.
  const elsewhere = opened.screen !== "enrollment" && opened.groupId !== undefined && opened.groupId !== group?.id;
  if (!elsewhere) return <Going opened={opened} />;
  const other = groups.find((g) => g.id === opened.groupId);
  return other && group ? <OtherGroup group={group} other={other} /> : <NotMine />;
}

function Going({ opened }: { opened: Opened }) {
  const router = useRouter();
  const [error, setError] = useState<unknown>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setError(undefined);
    placeOf(opened).then((place) => live && router.replace(place), (e: unknown) => live && setError(e));
    return () => {
      live = false;
    };
  }, [opened, router, attempt]);
  return <main className={u.page}>{error === undefined ? <Loading /> : <LoadFailed error={error} retry={() => setAttempt((a) => a + 1)} />}</main>;
}

function OtherGroup({ group, other }: { group: InsideGroup; other: InsideGroup }) {
  const t = useT();
  const online = useOnline();
  const { groupChosen } = useInside();
  const busy = useRef(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const open = async () => {
    if (busy.current) return;
    busy.current = true;
    setOpening(true);
    setError(undefined);
    try {
      // With the new group everything starts again, and this page finds it is of the open one.
      groupChosen(await contextsApi.activate(other.id));
    } catch (e) {
      setError(errorMessage(e));
      setOpening(false);
      busy.current = false;
    }
  };
  const names = { group: shortName(group.name), other: shortName(other.name) };
  return (
    <Screen
      offlineMessage="errors.offline"
      header={<GroupMark onLight name={names.group} />}
      actions={
        <>
          {online && error && <Notice>{t(error)}</Notice>}
          <Button kind={online ? "primary" : "disabled"} arrow aria-busy={opening} onClick={() => void open()}>{opening ? t("common.busy") : t("open.go", { group: names.other })}</Button>
          <ButtonLink href="/inicio" kind="quiet" center>{t("open.stay", { group: names.group })}</ButtonLink>
        </>
      }
    >
      <Title as="h1" size={44}>{t("open.other")}</Title>
      <p className={u.help17}>{t("open.otherHelp", names)}</p>
    </Screen>
  );
}

function NotMine() {
  const t = useT();
  return (
    <Screen offlineMessage="errors.offline" header={<GroupMark onLight />} actions={<ButtonLink href="/inicio" center>{t("open.home")}</ButtonLink>}>
      <Title as="h1" size={44}>{t("open.notMine")}</Title>
      <p className={u.help17}>{t("open.notMineHelp")}</p>
    </Screen>
  );
}
