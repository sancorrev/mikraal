"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useLocale, useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, Headline, Notice, PersonRow, SquareButton, Subtitle } from "@/components/ui";
import { applicationError, STEPS, useApplication } from "@/lib/enrollment/useApplication";
import { documentLanguage } from "@mikraal/common/i18n";
import { useStepNav } from "@/lib/step-nav";
import { FROM_REVIEW } from "../nombre/Name";
import { StepAction, StepTop } from "../parts";
import { fullName, initials, relationshipText } from "@/lib/people";
import s from "../application.module.css";

const MAX_GUARDIANS = 4;

/** 11 · ¿Quién cuida de…? Step 4. The person filling in is already there, with the data of their account. */
export function Guardians() {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const fromReview = useSearchParams().get("volver") === "revisar";
  const { local, saveOnServer, failed, retry } = useApplication(STEPS.guardians);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const [missingMine, setMissingMine] = useState(false);

  const name = local?.draft.member?.name ?? "";
  const guardians = local?.draft.guardians ?? [];
  const others = guardians.filter((g) => !g.isMe);
  const suffix = fromReview ? `&${FROM_REVIEW}` : "";
  const person = (n: string) => `${STEPS.person}?n=${n}${suffix}`;

  const invite =
    others.length === 0
      ? ""
      : others.length === 1
        ? t("application.guardians.inviteOne", { name: others[0]!.name })
        : t("application.guardians.inviteMany", {
            names: new Intl.ListFormat(documentLanguage(locale), { type: "conjunction" }).format(others.map((g) => g.name)),
          });

  const next = async () => {
    if (!local || busy) return;
    const me = guardians.find((g) => g.isMe);
    if (me && !me.relationship) {
      setMissingMine(true);
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await saveOnServer();
      nav.forward(STEPS.review);
    } catch (e) {
      setError(applicationError(e));
    } finally {
      setBusy(false);
    }
  };

  const message = error ?? (failed !== undefined ? applicationError(failed) : undefined);
  return (
    <Screen
      header={<StepTop step={4} back={fromReview ? STEPS.review : STEPS.birth} />}
      gap={28}
      onSubmit={next}
      actions={
        <>
          {missingMine && <Notice>{t("application.guardians.missingMine", { name })}</Notice>}
          {message && <Notice>{t(message)}</Notice>}
          <StepAction label={t("application.next")} ready={Boolean(local)} busy={busy} failed={failed !== undefined} retry={retry} />
        </>
      }
    >
      <div className={s.titleBlock}>
        <Headline>{t("application.guardians.title", { name })}</Headline>
        <Subtitle>{t("application.guardians.subtitle")}</Subtitle>
      </div>
      {local && (
        <div className={s.stack}>
          <ul className={s.stack} style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {guardians.map((g, i) => {
              const relation = relationshipText(t, g.relationship);
              return (
                <li key={`${i}-${g.name}`} className={g.isMe && missingMine && !g.relationship ? s.missing : undefined} style={{ borderRadius: 12 }}>
                  <PersonRow
                    initials={initials(g)}
                    name={fullName(g)}
                    main={g.isMe}
                    detail={g.isMe ? [relation, t("application.guardians.you")].filter(Boolean).join(" · ") : relation}
                    edit={
                      <SquareButton
                        small
                        icon="pencil"
                        label={g.isMe ? t("application.guardians.editMe", { name }) : t("application.guardians.edit", { name: g.name })}
                        onClick={() => nav.forward(person(g.isMe ? "yo" : String(i)))}
                      />
                    }
                  />
                </li>
              );
            })}
          </ul>
          {guardians.length < MAX_GUARDIANS && (
            <Button kind="secondary" icon="plus" onClick={() => nav.forward(person("nueva"))}>
              {t("application.guardians.add")}
            </Button>
          )}
        </div>
      )}
      <p className={s.note}>{[invite, t("application.guardians.custody")].filter(Boolean).join(" ")}</p>
    </Screen>
  );
}
