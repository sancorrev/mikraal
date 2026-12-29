"use client";

import { useState } from "react";
import { OpenFileNotices } from "@/components/inside/OpenFileNotices";
import { useT } from "@/components/Locale";
import { Button } from "@/components/ui";
import type { DocumentFile } from "@/lib/documents/types";
import { useOpenFile } from "@/lib/documents/useOpenFile";
import s from "../../../family.module.css";

/**
 * The button that opens a document. Without previews: opening one is recorded, so it is only asked for when the person
 * presses. With several pages, it first shows which.
 */
export function OpenPages({ files, label, white }: { files: readonly DocumentFile[]; label: string; white?: boolean }) {
  const t = useT();
  const { open, opening, ...result } = useOpenFile();
  const [choosing, setChoosing] = useState(false);
  const kind = white ? "white" : "quiet";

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
      <OpenFileNotices {...result} />
    </>
  );
}
