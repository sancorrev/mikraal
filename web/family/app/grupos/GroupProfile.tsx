"use client";

import { useEffect, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, ButtonLink, Feather, Headline, Notice, SquareLink } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { groupsApi } from "@/lib/groups/client";
import { applyPlace, type GroupRef } from "@/lib/groups/place";
import type { GroupPublicProfile } from "@/lib/groups/types";
import { ApiError } from "@/lib/http";
import { useAccessState } from "@/lib/useAccessState";
import s from "../buscar-grupo/groups.module.css";

type Load = { kind: "loading" } | { kind: "ready"; group: GroupPublicProfile } | { kind: "error"; message: MessageKey };

/**
 * 07 · Ficha del grupo, from the search or from the group's link. Only public data. With enrollment closed, no application
 * can start, and it says why.
 */
export function GroupProfile(ref: GroupRef) {
  const linkCode = "linkCode" in ref ? ref.linkCode : undefined;
  const groupId = "groupId" in ref ? ref.groupId : undefined;
  const gone: MessageKey = linkCode ? "group.linkNotFound" : "group.notFound";
  const t = useT();
  const { state, failed, retry } = useAccessState(["signed-in"]);
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!state) return;
    let live = true;
    setLoad({ kind: "loading" });
    (linkCode ? groupsApi.openLink(linkCode) : groupsApi.profile(groupId!)).then(
      (group) => live && setLoad({ kind: "ready", group }),
      (e) =>
        live &&
        setLoad({ kind: "error", message: e instanceof ApiError && e.code === "not-found" ? gone : errorMessage(e) }),
    );
    return () => {
      live = false;
    };
  }, [linkCode, groupId, gone, state, attempt]);

  useEffect(() => {
    if (failed !== undefined) setLoad({ kind: "error", message: errorMessage(failed) });
  }, [failed]);

  const group = load.kind === "ready" ? load.group : undefined;
  const open = group?.enrollmentOpen ?? false;

  return (
    <Screen
      decoration={<Feather color="var(--color-lila)" className={s.feather07} />}
      hero={
        <>
          <SquareLink href="/buscar-grupo" label={t("common.back")} onLight />
          <Headline className={s.groupTitle}>{group?.name ?? "\u00a0"}</Headline>
          <p className={s.town}>{group?.town ?? "\u00a0"}</p>
        </>
      }
      gap={20}
      actions={
        load.kind === "error" ? (
          <>
            <Notice>{t(load.message)}</Notice>
            {load.message !== gone && (
              <Button kind="quiet" onClick={() => (state ? setAttempt((a) => a + 1) : retry())}>{t("common.retry")}</Button>
            )}
          </>
        ) : (
          <>
            {group && !open && <Notice live={false}>{t("group.closedExplained")}</Notice>}
            {open ? (
              <ButtonLink href={applyPlace(group!.id, ref)} arrow>{t("group.apply")}</ButtonLink>
            ) : (
              <Button kind="disabled">{load.kind === "loading" ? t("common.busy") : t("group.closed")}</Button>
            )}
            <ButtonLink href="/ya-estoy-dentro" kind="quiet">{t("group.alreadyIn")}</ButtonLink>
          </>
        )
      }
    >
      {group ? (
        <section aria-labelledby="sections-title">
          <div className={s.sectionsHead}>
            <h2 id="sections-title" className={s.sectionsTitle}>{t("group.sections")}</h2>
            <span className={s.period}>
              {open ? t("group.openPeriod", { round: group.roundName ?? "" }).trim() : t("group.closed")}
            </span>
          </div>
          <ul className={s.sections}>
            {group.sections.map((section) => (
              <li key={section.type} className={s.section}>
                <span className={s.sectionName}>{section.name}</span>
                <span className={s.ages}>{t("group.ages", { min: section.minAge, max: section.maxAge })}</span>
              </li>
            ))}
          </ul>
          <p className={s.note}>{t("group.privateNote")}</p>
        </section>
      ) : (
        <div className={s.placeholder} aria-busy={load.kind === "loading"} />
      )}
    </Screen>
  );
}
