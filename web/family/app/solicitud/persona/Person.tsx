"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Field } from "@/components/controls";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, Feather, Headline, Notice } from "@/components/ui";
import { isEmail } from "@/lib/errors";
import type { EnrollmentGuardian, Relationship } from "@/lib/enrollment/types";
import { applicationError, STEPS, useApplication } from "@/lib/enrollment/useApplication";
import { useStepNav } from "@/lib/step-nav";
import { FROM_REVIEW } from "../nombre/Name";
import { BackLink, StepAction } from "../parts";
import { isRelationship, RELATIONSHIPS } from "@/lib/people";
import s from "../application.module.css";

/**
 * 12 · Añadir a una persona. No step bar. It also edits and removes. For the person filling in («yo»), only
 * what they are to the child: name and email come from their account.
 */
export function Person() {
  const t = useT();
  const nav = useStepNav();
  const params = useSearchParams();
  const which = params.get("n") ?? "nueva";
  const back = `${STEPS.guardians}${params.get("volver") === "revisar" ? `?${FROM_REVIEW}` : ""}`;
  const { local, update, failed, retry } = useApplication(undefined);
  const labelId = useId();
  const options = useRef<HTMLDivElement>(null);

  const guardians = local?.draft.guardians ?? [];
  const index = which === "yo" ? guardians.findIndex((g) => g.isMe) : which === "nueva" ? -1 : Number(which);
  const editing = index >= 0 ? guardians[index] : undefined;
  const me = which === "yo";

  const [name, setName] = useState("");
  const [surnames, setSurnames] = useState("");
  const [email, setEmail] = useState("");
  const [relationship, setRelationship] = useState<Relationship>();
  const [loaded, setLoaded] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!local || loaded) return;
    // An index that is not there (an old link): back to the list.
    if (which !== "nueva" && !editing) {
      nav.back(back);
      return;
    }
    setName(editing?.name ?? "");
    setSurnames(editing?.surnames ?? "");
    setEmail(editing?.email ?? "");
    setRelationship(isRelationship(editing?.relationship) ? editing.relationship : undefined);
    setLoaded(true);
  }, [local, loaded, which, editing, nav, back]);

  const errors = {
    name: !me && !name.trim() ? t("errors.required") : undefined,
    surnames: !me && !surnames.trim() ? t("errors.required") : undefined,
    email: me ? undefined : !email.trim() ? t("errors.required") : !isEmail(email) ? t("errors.email") : undefined,
    relationship: relationship ? undefined : t("application.person.choose"),
  };
  const bad = Object.values(errors).some(Boolean);

  useEffect(() => {
    if (!tried) return;
    const first = document.querySelector<HTMLElement>('main [aria-invalid="true"], main [data-invalid="true"] [role="radio"]');
    first?.focus();
  }, [tried]);

  const save = async () => {
    if (!local) return;
    if (bad) {
      if (tried) document.querySelector<HTMLElement>('main [aria-invalid="true"], main [data-invalid="true"] [role="radio"]')?.focus();
      setTried(true);
      return;
    }
    const person: EnrollmentGuardian = me
      ? { ...editing!, relationship }
      : { name: name.trim(), surnames: surnames.trim(), email: email.trim(), relationship, isMe: false };
    await update((d) => {
      const list = [...(d.draft.guardians ?? [])];
      if (index >= 0) list[index] = person;
      else list.push(person);
      return { ...d, draft: { ...d.draft, guardians: list } };
    });
    nav.back(back);
  };

  const remove = async () => {
    if (index < 0 || me) return;
    await update((d) => ({ ...d, draft: { ...d.draft, guardians: (d.draft.guardians ?? []).filter((_, i) => i !== index) } }));
    nav.back(back);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = (RELATIONSHIPS.indexOf(relationship ?? RELATIONSHIPS[0]!) + (relationship ? step : 0) + RELATIONSHIPS.length) % RELATIONSHIPS.length;
    setRelationship(RELATIONSHIPS[i]);
    options.current?.querySelectorAll<HTMLElement>('[role="radio"]')[i]?.focus();
  };

  const child = local?.draft.member?.name ?? "";
  const relationBad = tried && Boolean(errors.relationship);
  return (
    <Screen
      hero={
        <>
          <Feather color="var(--color-morado-claro)" className={s.feather12} />
          <BackLink href={back} label={t("application.person.close")} icon="close" onLight />
          <Headline className={[s.closeTitle].join(" ")}>
            {me ? t("application.person.titleMe", { name: child }) : t("application.person.title", { name: child })}
          </Headline>
        </>
      }
      onSubmit={save}
      actions={
        <>
          {failed !== undefined && <Notice>{t(applicationError(failed))}</Notice>}
          <StepAction center label={t("application.person.save")} ready={loaded} failed={failed !== undefined} retry={retry} />
        </>
      }
    >
      {!me && (
        <>
          <Field
            label={t("field.name")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            disabled={!loaded}
            autoCapitalize="words"
            maxLength={80}
            error={tried ? errors.name : undefined}
          />
          <Field
            label={t("field.surnames")}
            value={surnames}
            onChange={(e) => setSurnames(e.target.value)}
            autoComplete="off"
            disabled={!loaded}
            autoCapitalize="words"
            maxLength={120}
            error={tried ? errors.surnames : undefined}
          />
          <Field
            label={t("field.email")}
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="off"
            disabled={!loaded}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={254}
            error={tried ? errors.email : undefined}
          />
        </>
      )}
      <div className={me ? undefined : s.relationship}>
        <span id={labelId} className={me ? "visually-hidden" : s.relationLabel}>
          {me ? t("application.person.titleMe", { name: child }) : t("application.person.is")}
        </span>
        <div
          ref={options}
          role="radiogroup"
          aria-labelledby={labelId}
          aria-describedby={relationBad ? `${labelId}-error` : undefined}
          data-invalid={relationBad || undefined}
          className={[s.relations, relationBad ? s.relationsBad : ""].join(" ")}
          onKeyDown={onKeyDown}
        >
          {RELATIONSHIPS.map((r, i) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={relationship === r}
              tabIndex={relationship ? (relationship === r ? 0 : -1) : i === 0 ? 0 : -1}
              disabled={!loaded}
              onClick={() => setRelationship(r)}
              className={s.relation}
            >
              {t(`relationship.${r}`)}
            </button>
          ))}
        </div>
        {relationBad && <Notice id={`${labelId}-error`}>{errors.relationship}</Notice>}
      </div>
      {!me && <p className={[s.note, s.personNote].join(" ")}>{t("application.person.note")}</p>}
      {editing && !me && (
        <Button kind="quiet" onClick={remove}>{t("application.person.remove", { name: editing.name })}</Button>
      )}
    </Screen>
  );
}
