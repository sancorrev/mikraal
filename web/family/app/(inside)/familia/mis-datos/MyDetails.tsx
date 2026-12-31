"use client";

import { useRef, useState } from "react";
import type { Locale, MessageKey } from "@mikraal/common/i18n";
import { Field, OptionGroup } from "@/components/controls";
import { CloseLink } from "@/components/inside/CloseLink";
import { useInside } from "@/components/inside/InsideProvider";
import { Title } from "@/components/inside/pieces";
import { useT } from "@/components/Locale";
import { Screen, useOnline } from "@/components/Screen";
import { Button, Notice } from "@/components/ui";
import { accountApi } from "@/lib/account/client";
import { errorMessage, isPhone } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { LANGUAGE_OPTIONS } from "@/lib/language";
import { useStepNav } from "@/lib/step-nav";
import { useLanguage } from "./useLanguage";
import u from "@/components/inside/inside.module.css";
import s from "../family.module.css";

type Errors = Partial<Record<"name" | "surnames" | "phone", MessageKey>>;

/** 20 · Tu nombre e idioma. The language changes when it is pressed; the rest, with «Guardar». */
export function MyDetails() {
  const t = useT();
  const nav = useStepNav();
  const online = useOnline();
  const { account, accountChanged, email } = useInside();
  const [name, setName] = useState(account.name ?? "");
  const [surnames, setSurnames] = useState(account.surnames ?? "");
  const [phone, setPhone] = useState(account.phone ?? "");
  const { language, choose, error: languageError } = useLanguage();
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<MessageKey>();
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (busy.current || !online) return;
    const clean = { name: name.trim(), surnames: surnames.trim(), phone: phone.trim() };
    const wrong: Errors = {
      name: clean.name ? undefined : "errors.required",
      surnames: clean.surnames ? undefined : "errors.required",
      // It can be changed, not taken away: the contract has no way to do it.
      phone: (clean.phone || account.phone) && !isPhone(clean.phone) ? "details.phoneInvalid" : undefined,
    };
    setErrors(wrong);
    setError(undefined);
    if (wrong.name || wrong.surnames || wrong.phone) return;
    busy.current = true;
    setSaving(true);
    try {
      accountChanged(await accountApi.change({ name: clean.name, surnames: clean.surnames, ...(clean.phone ? { phone: clean.phone } : {}) }));
      nav.leave("/familia");
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
      busy.current = false;
    }
  };

  const offline = languageError instanceof ApiError && languageError.code === "offline";
  return (
    <Screen
      offlineMessage="myDetails.offline"
      onSubmit={() => void save()}
      header={<CloseLink href="/familia" />}
      actions={
        <>
          {online && error && <Notice>{t(error)}</Notice>}
          <Button type="submit" center kind={online ? "primary" : "disabled"} aria-busy={saving}>{saving ? t("common.busy") : t("myDetails.save")}</Button>
        </>
      }
    >
      <Title as="h1" size={44}>{t("myDetails.title")}</Title>
      <div className={s.fields}>
        <Field label={t("field.name")} autoComplete="given-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} error={errors.name && t(errors.name)} />
        <Field label={t("field.surnames")} autoComplete="family-name" value={surnames} maxLength={120} onChange={(e) => setSurnames(e.target.value)} error={errors.surnames && t(errors.surnames)} />
        <Field label={t("field.phone")} type="tel" inputMode="tel" autoComplete="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} error={errors.phone && t(errors.phone)} />
      </div>
      <section className={s.language}>
        <h2 id="language" className={s.semibold}>{t("details.language")}</h2>
        <OptionGroup<Locale> labelledBy="language" options={LANGUAGE_OPTIONS} value={language} onChange={choose} />
        {languageError !== undefined && <Notice>{t(offline ? "errors.offline" : "myDetails.languageFailed")}</Notice>}
      </section>
      <div className={s.email}>
        <p className={u.help}>{t("myDetails.email")}</p>
        <p className={s.address}>{email}</p>
        <p className={u.help}>{t("myDetails.emailHelp")}</p>
      </div>
    </Screen>
  );
}
