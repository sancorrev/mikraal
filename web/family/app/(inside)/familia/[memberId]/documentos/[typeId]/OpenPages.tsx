"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useT } from "@/components/Locale";
import { Button, Icon, Notice } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { ApiError } from "@/lib/http";
import { openFile } from "@/lib/documents/open";
import type { DocumentFile } from "@/lib/documents/types";
import s from "../../../family.module.css";

/**
 * The button that opens a document. Without previews: opening one is recorded, so it is only asked for when the person
 * presses. With several pages, it first shows which.
 */
export function OpenPages({ files, label, white }: { files: readonly DocumentFile[]; label: string; white?: boolean }) {
  const t = useT();
  const busy = useRef(false);
  const [opening, setOpening] = useState<string>();
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const [blocked, setBlocked] = useState<string>();
  const kind = white ? "white" : "quiet";

  const open = async (id: string) => {
    if (busy.current) return;
    busy.current = true;
    setOpening(id);
    setError(undefined);
    setBlocked(undefined);
    try {
      setBlocked(await openFile(id));
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? "document.fileGone" : errorMessage(e));
    }
    setOpening(undefined);
    busy.current = false;
  };

  const [first, ...others] = files;
  if (!first) return null;
  return (
    <>
      {others.length === 0 ? (
        <Button kind={kind} trailing="chevronRight" aria-busy={Boolean(opening)} onClick={() => void open(first.id)}>
          {opening ? t("common.busy") : label}
        </Button>
      ) : (
        <Button kind={kind} trailing="chevronRight" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>{label}</Button>
      )}
      {choosing && (
        <ul className={s.pages}>
          {files.map((f, i) => (
            <li key={f.id}>
              <Button kind={kind} trailing="chevronRight" aria-busy={opening === f.id} aria-label={t("document.openPage", { number: i + 1 })} onClick={() => void open(f.id)}>
                {opening === f.id ? t("common.busy") : t("document.page", { number: i + 1 })}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && <Notice>{t(error)}</Notice>}
      {blocked && (
        <Notice>
          {t("document.blocked")}{" "}
          <a href={blocked} target="_blank" rel="noopener noreferrer" className={s.blockedLink} onClick={() => setBlocked(undefined)}>{t("document.openNow")}<Icon name="arrowRight" size={18} /></a>
        </Notice>
      )}
    </>
  );
}
