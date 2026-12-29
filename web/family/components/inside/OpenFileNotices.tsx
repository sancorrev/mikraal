"use client";

import { useT } from "@/components/Locale";
import { Icon, Notice } from "@/components/ui";
import type { useOpenFile } from "@/lib/documents/useOpenFile";
import s from "./blocks.module.css";

/** Under what opens a file: it could not, or the browser did not let the tab open and it is offered as a link. */
export function OpenFileNotices({ error, blocked, opened }: Pick<ReturnType<typeof useOpenFile>, "error" | "blocked" | "opened">) {
  const t = useT();
  return (
    <>
      {error && <Notice>{t(error)}</Notice>}
      {blocked && (
        <Notice>
          {t("document.blocked")}{" "}
          <a href={blocked} target="_blank" rel="noopener noreferrer" className={s.blockedLink} onClick={opened}>{t("document.openNow")}<Icon name="arrowRight" size={18} /></a>
        </Notice>
      )}
    </>
  );
}
