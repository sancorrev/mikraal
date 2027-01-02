"use client";

import { FileText, Plus, X } from "lucide-react";
import { useRef } from "react";
import { fileKind } from "@/lib/communication/describe";
import { ACCEPTED, MOST_FILES } from "@/lib/communication/files";
import type { Attachment } from "@/lib/communication/types";
import type { Action } from "@/lib/use-action";
import { ProblemText } from "../ProblemText";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";

interface AttachmentsFieldProps {
  files: readonly Attachment[];
  upload: Action<[files: readonly File[]]>;
  onRemove: (id: string) => void;
}

/** What goes with the announcement. Each file is sent as soon as it is chosen. */
export function AttachmentsField({ files, upload, onRemove }: AttachmentsFieldProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const input = useRef<HTMLInputElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const room = MOST_FILES - files.length;
  return (
    <div role="group" aria-label={t("board.files")} className="flex flex-col gap-2">
      <p className="text-strong">{t("board.files")}</p>
      {files.length > 0 && (
        <ul className="flex flex-col divide-y divide-line border-b border-line">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-3 py-1">
              <FileText aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0 text-ink-soft" />
              <span className="min-w-0 flex-1 wrap-anywhere">
                {file.name} <span className="text-small text-ink-soft">{fileKind(t, file, locale)}</span>
              </span>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t("board.files.remove", { file: file.name })}
                onClick={() => {
                  onRemove(file.id);
                  // The button goes away with its file.
                  add.current?.focus();
                }}
              >
                <X aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button ref={add} size="sm" aria-disabled={upload.isBusy || room <= 0} onClick={() => !upload.isBusy && room > 0 && input.current?.click()}>
          <Plus aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
          {t(upload.isBusy ? "board.files.sending" : "board.files.add")}
        </Button>
        <span className="text-small text-ink-soft">{t(room > 0 ? "board.files.help" : "board.files.full")}</span>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={ACCEPTED}
        aria-label={t("board.files.add")}
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])].slice(0, room);
          // So that the same file can be chosen again.
          event.target.value = "";
          if (chosen.length > 0) void upload.run(chosen);
        }}
      />
      <p role="status" className="sr-only">
        {upload.isBusy && t("board.files.sending")}
      </p>
      <ProblemText problem={upload.problem} />
    </div>
  );
}
