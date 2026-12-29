"use client";

import { Smartphone } from "lucide-react";
import type { Locale } from "@mikraal/common/i18n";
import { paragraphs, servedLanguage, written, type TextDraft, type Wording } from "@/lib/document-types/text";
import type { DocumentType } from "@/lib/document-types/types";
import { FamilyFrame, FamilyView } from "../FamilyView";
import { useTexts } from "../Texts";

interface TextReadingProps {
  type: Pick<DocumentType, "name" | "answerKind">;
  text: TextDraft;
  language: Locale;
  wording: Wording;
  level?: 2 | 3;
}

/**
 * The text as a family reads it. It is always text, never HTML. What comes under it is told and not drawn: here nobody
 * signs, and nothing may look as if they could.
 */
export function TextReading({ type, text, language, wording, level = 2 }: TextReadingProps) {
  const t = useTexts();
  const served = servedLanguage(text, language, wording);
  const parts = paragraphs(written(text, served, wording));
  return (
    <FamilyView icon={Smartphone} title={t("texts.preview")} level={level}>
      <p className="text-small text-ink-soft">{t(`texts.reader.${wording}`)}</p>
      {served !== language && <p className="text-small">{t("texts.preview.fallback", { language: t(`language.${language}`), served: t(`language.${served}`) })}</p>}
      <FamilyFrame>
        <div className="flex max-w-reading-max flex-col gap-3">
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
      </FamilyFrame>
      <p className="text-small text-ink-soft">{t(type.answerKind === "yes-no" ? "texts.preview.answer.yes-no" : "texts.preview.answer.acknowledge")}</p>
    </FamilyView>
  );
}
