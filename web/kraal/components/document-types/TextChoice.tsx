"use client";

import type { Locale } from "@mikraal/common/i18n";
import type { Wording } from "@/lib/document-types/text";
import { FilterChips } from "../FilterChips";
import { useTexts } from "../Texts";

interface TextChoiceProps {
  languages: readonly Locale[];
  language: Locale;
  onLanguage: (language: Locale) => void;
  wordings: readonly Wording[];
  wording: Wording;
  onWording: (wording: Wording) => void;
}

/** Which of the texts is on screen: its language and who it speaks as. */
export function TextChoice({ languages, language, onLanguage, wordings, wording, onWording }: TextChoiceProps) {
  const t = useTexts();
  return (
    <div className="flex flex-col gap-4">
      {languages.length > 1 && (
        <FilterChips
          label={t("texts.language")}
          options={languages.map((id) => ({ id, label: t(`language.${id}`) }))}
          value={language}
          onChange={onLanguage}
        />
      )}
      {wordings.length > 1 && (
        <FilterChips
          label={t("texts.wording")}
          options={wordings.map((id) => ({ id, label: t(`texts.wording.${id}`) }))}
          value={wording}
          onChange={onWording}
        />
      )}
    </div>
  );
}
