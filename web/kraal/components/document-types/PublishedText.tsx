"use client";

import { LOCALES, type Locale } from "@mikraal/common/i18n";
import { useState } from "react";
import { REFERENCE, textDraftOf, WORDINGS, written, type Wording } from "@/lib/document-types/text";
import type { DocumentType, TextVersion } from "@/lib/document-types/types";
import { TextChoice } from "./TextChoice";
import { TextReading } from "./TextReading";

/** A published version, only to be read. */
export function PublishedText({ type, version }: { type: DocumentType; version: TextVersion }) {
  const [language, setLanguage] = useState<Locale>(REFERENCE);
  const [chosen, setWording] = useState<Wording>("guardian");
  const text = textDraftOf(version);
  const wordings = WORDINGS.filter((one) => written(text, language, one) !== "");
  const wording = wordings.includes(chosen) ? chosen : "guardian";
  return (
    <div className="flex flex-col gap-4">
      <TextChoice
        languages={LOCALES.filter((one) => version.texts.some((of) => of.language === one))}
        language={language}
        onLanguage={setLanguage}
        wordings={wordings}
        wording={wording}
        onWording={setWording}
      />
      <TextReading type={type} text={text} language={language} wording={wording} />
    </div>
  );
}
