"use client";

import type { Locale } from "@mikraal/common/i18n";
import type { Wording } from "@/lib/document-types/text";
import { FilterSelect } from "../FilterSelect";
import { useTexts } from "../Texts";
import { Toolbar } from "../Toolbar";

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
    <Toolbar>
      {languages.length > 1 && (
        <FilterSelect
          label={t("texts.language")}
          options={languages.map((id) => ({ id, label: t(`language.${id}`) }))}
          value={language}
          onChange={onLanguage}
        />
      )}
      {wordings.length > 1 && (
        <FilterSelect
          label={t("texts.wording")}
          options={wordings.map((id) => ({ id, label: t(`texts.wording.${id}`) }))}
          value={wording}
          onChange={onWording}
        />
      )}
    </Toolbar>
  );
}
