"use client";

import { Smartphone } from "lucide-react";
import { useId } from "react";
import type { Locale } from "@mikraal/common/i18n";
import { paragraphs, servedLanguage, written, type TextDraft, type Wording } from "@/lib/document-types/text";
import type { DocumentType } from "@/lib/document-types/types";
import { useTexts } from "../Texts";

interface TextReadingProps {
  type: Pick<DocumentType, "name" | "answerKind">;
  text: TextDraft;
  language: Locale;
  wording: Wording;
}

/**
 * The text as a family reads it. It is always text, never HTML. What comes under it is told and not drawn: here nobody
 * signs, and nothing may look as if they could.
 */
export function TextReading({ type, text, language, wording }: TextReadingProps) {
  const t = useTexts();
  const id = useId();
  const served = servedLanguage(text, language, wording);
  const parts = paragraphs(written(text, served, wording));
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-card bg-brand-soft p-5 [--ink-soft:var(--ink)]">
      <h2 id={id} className="flex items-center gap-3 text-strong">
        <Smartphone aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0" />
        {t("texts.preview")}
      </h2>
      <p className="text-small">{t(`texts.reader.${wording}`)}</p>
      {served !== language && <p className="text-small">{t("texts.preview.fallback", { language: t(`language.${language}`), served: t(`language.${served}`) })}</p>}
      <div className="flex flex-col gap-4 rounded-card bg-surface p-5 wrap-anywhere">
        <p className="text-heading">{type.name || t("types.one")}</p>
        {parts.length === 0 ? (
          <p className="text-ink-soft">{t("texts.preview.empty")}</p>
        ) : (
          <div lang={served} className="flex flex-col gap-4 whitespace-pre-line">
            {parts.map((part, at) => (
              <p key={at}>{part}</p>
            ))}
          </div>
        )}
      </div>
      <p className="text-small">{t(type.answerKind === "yes-no" ? "texts.preview.answer.yes-no" : "texts.preview.answer.acknowledge")}</p>
    </section>
  );
}
