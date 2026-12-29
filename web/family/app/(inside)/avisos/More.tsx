"use client";

import { useT } from "@/components/Locale";
import { Button, Notice } from "@/components/ui";
import type { useMore } from "./useMore";

export function More({ hasMore, state, more }: Omit<ReturnType<typeof useMore>, "items">) {
  const t = useT();
  if (!hasMore) return null;
  return (
    <>
      <Button kind="secondary" center aria-busy={state === "loading"} onClick={() => void more()}>{state === "loading" ? t("common.busy") : t("notices.more")}</Button>
      {/* Under it: if it went away above, a second tap would press what comes after. */}
      {state === "failed" && <Notice>{t("notices.moreFailed")}</Notice>}
    </>
  );
}
