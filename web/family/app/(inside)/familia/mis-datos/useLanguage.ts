"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Locale } from "@mikraal/common/i18n";
import { useInside } from "@/components/inside/InsideProvider";
import { accountApi } from "@/lib/account/client";
import { applyLanguage } from "@/lib/language";

/**
 * The language of the app and the account's. It changes at once and is saved behind; if it cannot be saved, it goes back
 * to the one there was. Pressing several in a row sends one after another, and the last one stays.
 */
export function useLanguage() {
  const router = useRouter();
  const { account, accountChanged } = useInside();
  const [language, setLanguage] = useState<Locale>(account.language);
  const [error, setError] = useState<unknown>();
  const saved = useRef<Locale>(account.language);
  const wanted = useRef<Locale>(account.language);
  const saving = useRef<Promise<void>>(Promise.resolve());

  const show = (value: Locale) => {
    wanted.current = value;
    setLanguage(value);
    applyLanguage(value);
    router.refresh();
  };
  const save = async () => {
    const value = wanted.current;
    if (value === saved.current) return;
    try {
      accountChanged(await accountApi.change({ language: value }));
      saved.current = value;
    } catch (e) {
      if (wanted.current !== value) return;
      setError(e);
      show(saved.current);
    }
  };
  const choose = (value: Locale) => {
    if (value === wanted.current) return;
    setError(undefined);
    show(value);
    saving.current = saving.current.then(save);
  };
  return { language, choose, error };
}
