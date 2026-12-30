"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { LeafCorner } from "@/components/LeafCorner";
import { ButtonLink, Headline, Icon, Notice, SquareLink } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { groupsApi } from "@/lib/groups/client";
import { badge, shortName } from "@/lib/groups/names";
import type { GroupPublicProfile } from "@/lib/groups/types";
import { useAccessState } from "@/lib/useAccessState";
import s from "./groups.module.css";

const MIN_LETTERS = 3;
const WAIT_MS = 300;

type Result =
  | { kind: "idle" }
  | { kind: "searching" }
  | { kind: "found"; groups: GroupPublicProfile[] }
  | { kind: "error"; message: MessageKey };

/** 06 · ¿Cuál es tu grupo? From 3 letters, without accents. Never asks for the location. */
export function FindGroup() {
  const t = useT();
  const online = useOnline();
  const inputId = useId();
  const { state, failed } = useAccessState(["signed-in"]);
  const [text, setText] = useState("");
  const [result, setResult] = useState<Result>({ kind: "idle" });

  useEffect(() => {
    const query = text.trim();
    if (!state || query.length < MIN_LETTERS) {
      setResult({ kind: "idle" });
      return;
    }
    let live = true;
    setResult({ kind: "searching" });
    const timer = setTimeout(() => {
      groupsApi.search(query).then(
        (found) => live && setResult({ kind: "found", groups: found.groups }),
        (e) => live && setResult({ kind: "error", message: errorMessage(e) }),
      );
    }, WAIT_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [text, state, online]);

  return (
    <Screen
      top={
        <div className={s.searchTop}>
          <LeafCorner />
          <div className={s.searchTopInner}>
            <SquareLink href="/crear-cuenta/tus-datos" label={t("common.back")} onLight />
            <Headline className={s.bigTitle}>{t("find.title")}</Headline>
            <div className={s.search}>
              <label htmlFor={inputId} className="visually-hidden">{t("find.label")}</label>
              <span className={s.searchIcon}><Icon name="search" size={24} /></span>
              <input
                id={inputId}
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                spellCheck={false}
                className={s.searchInput}
                value={text}
                maxLength={80}
                onChange={(e) => setText(e.target.value)}
                aria-describedby={`${inputId}-status`}
              />
            </div>
          </div>
        </div>
      }
      gap={10}
      actions={<ButtonLink href="/escanear" icon="qr" kind="primary" center>{t("find.scan")}</ButtonLink>}
    >
      <div id={`${inputId}-status`} aria-live="polite" className={s.results}>
        {failed !== undefined && <Notice live={false}>{t(errorMessage(failed))}</Notice>}
        {result.kind === "idle" && failed === undefined && <p className={s.hint}>{t("find.hint")}</p>}
        {result.kind === "searching" && <p className={s.hint}>{t("find.searching")}</p>}
        {result.kind === "error" && <Notice live={false}>{t(result.message)}</Notice>}
        {result.kind === "found" && result.groups.length === 0 && <p className={s.hint}>{t("find.none")}</p>}
        {result.kind === "found" && result.groups.length > 0 && (
          <>
            <span className="visually-hidden">{t("find.count", { count: result.groups.length })}</span>
            <ul className={s.list}>
              {result.groups.map((g) => (
                <li key={g.id}>
                  <Link href={`/grupos/${g.id}`} className={s.result}>
                    <span aria-hidden="true" className={[s.badge, g.enrollmentOpen ? s.badgeOpen : ""].join(" ")}>{badge(g.name)}</span>
                    <span className={s.resultText}>
                      <span className={s.resultName}>{shortName(g.name)}</span>
                      <span className={s.resultTown}>{g.town}</span>
                      <span className={s.resultState}>{t(g.enrollmentOpen ? "find.open" : "find.closed")}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className={s.hint}>{t("find.notThere")}</p>
          </>
        )}
      </div>
    </Screen>
  );
}
