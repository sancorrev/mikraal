"use client";

import { LOCALES, type Locale } from "@mikraal/common/i18n";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { moment } from "@/lib/dates";
import { documentTypes } from "@/lib/document-types";
import { typeHref } from "@/lib/document-types/routes";
import {
  isSameText, REFERENCE, textDraftOf, textGap, versionOf, withText, WORDING_LENGTH, wordingsFor, written, reachesAdults,
  type Reach, type TextDraft, type TextGap, type Wording,
} from "@/lib/document-types/text";
import type { DocumentType, TextVersion } from "@/lib/document-types/types";
import { ROUTES } from "@/lib/navigation/routes";
import { decide, Overtaken } from "@/lib/requests/overtaken";
import { uuidv7 } from "@/lib/uuid";
import { CheckboxRow } from "../CheckboxRow";
import { useDraft } from "../frame/Drafts";
import { FormPanel } from "../FormPanel";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { Notice } from "../Notice";
import { DecisionForm } from "../review/DecisionForm";
import { MessageField } from "../review/MessageField";
import { ReviewDialog } from "../review/ReviewDialog";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { OnlyManagers } from "../frame/OnlyManagers";
import { isSigned } from "./texts";
import { TextChoice } from "./TextChoice";
import { TextReading } from "./TextReading";
import { useType } from "./use-types";

/** Writing the text of a type to be signed, and publishing it as a new version. */
export function WriteTextPage({ id }: { id: string }) {
  const t = useTexts();
  const [resource, reload] = useType(id);
  const name = resource.status === "ready" ? resource.data.type.name : t("types.one");
  return (
    <KraalPage
      title={t("texts.write")}
      trail={[{ label: t("nav.documents"), href: ROUTES.documents }, { label: name, href: typeHref(id) }]}
    >
      <OnlyManagers>
        <ResourceView resource={resource} onRetry={reload}>
          {({ type, versions, sections }) =>
            isSigned(type) ? (
              <Editor type={type} current={versions[0]} reach={reachesAdults(type.appliesTo, sections)} onOvertaken={reload} />
            ) : (
              <Notice>
                <p>{t("errors.not-read-and-sign")}</p>
              </Notice>
            )
          }
        </ResourceView>
      </OnlyManagers>
    </KraalPage>
  );
}

interface EditorProps {
  type: DocumentType;
  /** The one in force, if there is any. */
  current: TextVersion | undefined;
  reach: Reach;
  /** Somebody else has published or archived it: what is on screen is old, but not what is being written. */
  onOvertaken: () => void;
}

function Editor({ type, current, reach, onOvertaken }: EditorProps) {
  const t = useTexts();
  const published = textDraftOf(current);
  const [draft, setDraft] = useDraft<TextDraft>(`text:${type.id}`);
  const [wasKept, setWasKept] = useState(draft !== undefined);
  const [language, setLanguage] = useState<Locale>(REFERENCE);
  const [chosen, setWording] = useState<Wording>("guardian");
  const [problem, setProblem] = useState<TextGap | "same">();
  const [isConfirming, setIsConfirming] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const text = draft ?? published;
  const wordings = wordingsFor(reach, text);
  const wording = wordings.includes(chosen) ? chosen : "guardian";
  const gap = typeof problem === "object" && problem.language === language && problem.wording === wording ? problem : undefined;

  function review() {
    const missing = textGap(text, reach) ?? (current && isSameText(text, published) ? "same" : undefined);
    setProblem(missing);
    if (!missing) return setIsConfirming(true);
    if (missing === "same") return;
    setLanguage(missing.language);
    setWording(missing.wording);
    // The same field shows each of the texts: it is there already.
    field.current?.focus();
  }

  if (type.archived) {
    return (
      <Notice>
        <p>{t("texts.archivedMeanwhile")}</p>
      </Notice>
    );
  }
  return (
    <div className="flex flex-col gap-6 desktop:gap-4">
      {wasKept && draft && (
        <Notice
          action={
            <Button
              size="sm"
              onClick={() => {
                setDraft(undefined);
                setWasKept(false);
                // The button goes away with what it discards.
                field.current?.focus();
              }}
            >
              {t("texts.discard")}
            </Button>
          }
        >
          <p>{t("texts.kept")}</p>
        </Notice>
      )}
      <p className="text-ink-soft">{current ? t("texts.write.next", { version: current.version, next: current.version + 1 }) : t("texts.write.first")}</p>
      <div className="flex flex-col gap-2">
        <TextChoice languages={LOCALES} language={language} onLanguage={setLanguage} wordings={wordings} wording={wording} onWording={setWording} />
        <p className="text-small text-ink-soft">{t(language === REFERENCE ? "texts.language.reference" : "texts.language.other")}</p>
      </div>
      <div className="grid items-start gap-6 desktop:grid-cols-2 desktop:gap-4">
        <form
          noValidate
          className="min-w-0"
          onSubmit={(event) => {
            event.preventDefault();
            review();
          }}
        >
          <FormPanel>
            <MessageField
              fieldRef={field}
              label={t("texts.field", { language: t(`language.${language}`), wording: t(`texts.wording.${wording}`) })}
              audience={t("texts.field.help")}
              value={written(text, language, wording)}
              maxLength={WORDING_LENGTH}
              rows={16}
              isRequired={language === REFERENCE}
              missing={gap && t(language === REFERENCE ? "texts.missing" : "texts.missing.other")}
              onChange={(value) => {
                setDraft(withText(text, language, wording, value));
                setProblem(undefined);
              }}
            />
            <p role="alert" className="empty:hidden">{problem === "same" && t("texts.same")}</p>
            <Button type="submit" variant="primary" size="lg" className="tablet:self-start">
              {t("texts.publish")}
            </Button>
          </FormPanel>
        </form>
        <Card>
          <TextReading type={type} text={text} language={language} wording={wording} />
        </Card>
      </div>
      <ReviewDialog isOpen={isConfirming} onOpenChange={setIsConfirming}>
        <Publishing
          type={type}
          current={current}
          text={text}
          onPublished={() => setDraft(undefined)}
          onOvertaken={() => {
            setIsConfirming(false);
            setWasKept(false);
            onOvertaken();
          }}
        />
      </ReviewDialog>
    </div>
  );
}

interface PublishingProps extends Pick<EditorProps, "type" | "current" | "onOvertaken"> {
  text: TextDraft;
  onPublished: () => void;
}

/** It reaches every family and cannot be taken back: what it means, before. */
function Publishing({ type, current, text, onPublished, onOvertaken }: PublishingProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const router = useRouter();
  // One for each confirmation: sending it twice, or again after losing the answer, publishes one.
  const [id] = useState(() => uuidv7());
  const [asksAgain, setAsksAgain] = useState(false);

  /** The contract publishes over whatever there is, so whether somebody else has published is asked just before. */
  async function publish() {
    const [latest] = await documentTypes.versions(type.id);
    if (latest?.id === id) return;
    if (latest && latest.id !== current?.id) {
      throw new Overtaken(t("texts.overtaken", { version: latest.version, date: moment(latest.publishedAt, timeZone, locale) }));
    }
    await documentTypes.publish(type.id, versionOf(id, text, asksAgain));
  }

  return (
    <DecisionForm
      title={t("texts.publish.title", { version: (current?.version ?? 0) + 1 })}
      description={t(current ? "texts.publish.text" : "texts.publish.textFirst", { name: type.name })}
      confirmLabel={t("texts.publish.confirm")}
      onConfirm={() => decide(publish, async () => t("texts.archivedMeanwhile"))}
      onDone={() => {
        onPublished();
        router.replace(typeHref(type.id));
      }}
      onOvertaken={onOvertaken}
    >
      {current && (
        <div className="flex flex-col gap-1 border-y border-line py-3">
          <CheckboxRow label={t("texts.publish.again")} isChecked={asksAgain} onChange={setAsksAgain} />
          <p>{t(asksAgain ? "texts.publish.again.yes" : "texts.publish.again.no")}</p>
        </div>
      )}
      <p>{t("texts.fixed")}</p>
    </DecisionForm>
  );
}
