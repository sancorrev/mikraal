"use client";

import { FileText, Image as ImageIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { openFile } from "@/lib/documents";
import type { DocumentFile } from "@/lib/documents/types";
import { useAction } from "@/lib/use-action";
import { ProblemText } from "../ProblemText";
import { Section } from "../Section";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { FileViewer } from "./FileViewer";

interface FilesPanelProps {
  /** Those of the version in force, if there is one. */
  current?: readonly DocumentFile[];
  submitted: readonly DocumentFile[];
  isMedical: boolean;
}

interface OpenedFile {
  file: DocumentFile;
  content: Blob;
}

/**
 * The files, by name: each one is asked for when it is pressed, one at a time and never again by itself, because
 * opening it can be recorded. It is kept only while it is on screen.
 */
export function FilesPanel({ current, submitted, isMedical }: FilesPanelProps) {
  const t = useTexts();
  const [opened, setOpened] = useState<OpenedFile>();
  const [asked, setAsked] = useState<string>();
  const button = useRef<HTMLElement>(null);
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => void (isMounted.current = false);
  }, []);

  const { isBusy, problem, run } = useAction(async (file: DocumentFile) => {
    setAsked(file.id);
    setOpened(undefined);
    const content = await openFile(file.id);
    if (isMounted.current) setOpened({ file, content });
  });

  const list = (files: readonly DocumentFile[]) => (
    <ul className="flex flex-col gap-2">
      {files.map((file) => (
        <li key={file.id}>
          <FileButton
            file={file}
            isOpen={opened?.file.id === file.id}
            isBusy={isBusy && asked === file.id}
            onOpen={(element) => {
              button.current = element;
              void run(file);
            }}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <Section title={t("documents.filesField")}>
      {isMedical && <p className="text-small">{t("documents.recorded")}</p>}
      <div className="grid gap-4 tablet:grid-cols-2">
        {current && (
          <div className="flex min-w-0 flex-col gap-2">
            <h4 className="text-label text-ink-soft">{t("documents.current")}</h4>
            {list(current)}
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-2">
          <h4 className="text-label text-ink-soft">{t("documents.new")}</h4>
          {list(submitted)}
        </div>
      </div>
      <ProblemText problem={problem} />
      {opened && (
        <FileViewer
          key={opened.file.id}
          name={opened.file.name}
          content={opened.content}
          onClose={() => {
            setOpened(undefined);
            button.current?.focus();
          }}
        />
      )}
    </Section>
  );
}

interface FileButtonProps {
  file: DocumentFile;
  isOpen: boolean;
  isBusy: boolean;
  onOpen: (button: HTMLElement) => void;
}

function FileButton({ file, isOpen, isBusy, onOpen }: FileButtonProps) {
  const t = useTexts();
  const Icon = file.mimeType === "application/pdf" ? FileText : ImageIcon;
  return (
    <Button
      variant="plain"
      className="w-full justify-start text-left aria-[current=true]:bg-brand-soft"
      aria-current={isOpen ? "true" : undefined}
      aria-disabled={isBusy}
      onClick={(event) => !isOpen && onOpen(event.currentTarget)}
    >
      <Icon aria-hidden="true" strokeWidth={1.75} className="size-icon-md" />
      <span className="min-w-0 wrap-anywhere">{isBusy ? t("common.busy") : t("documents.open", { file: file.name })}</span>
    </Button>
  );
}
