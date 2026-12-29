"use client";

import { useState } from "react";
import type { Choice } from "@/lib/choices";
import { documentTypes } from "@/lib/document-types";
import { editTypeHref } from "@/lib/document-types/routes";
import { reachesAdults } from "@/lib/document-types/text";
import type { DocumentType, TextVersion } from "@/lib/document-types/types";
import { ROUTES } from "@/lib/navigation/routes";
import type { RosterMember } from "@/lib/roster/types";
import { managesFamilies } from "@/lib/workspace/offers";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { isSigned, sectionsText } from "./texts";
import { TypeText } from "./TypeText";
import { useType } from "./use-types";

/** One of the documents the group asks for: how it is, its text and whether it is still in use. */
export function TypePage({ id }: { id: string }) {
  const t = useTexts();
  const { workspace } = useFrame();
  const [resource, reload] = useType(id);
  const manages = managesFamilies(workspace);
  const type = resource.status === "ready" ? resource.data.type : undefined;
  return (
    <KraalPage
      title={type?.name ?? t("types.one")}
      trail={[{ label: t("nav.documents"), href: ROUTES.documents }]}
      action={type && manages ? { label: t("types.edit"), href: editTypeHref(id) } : undefined}
    >
      <ResourceView resource={resource} onRetry={reload}>
        {(data) => <Loaded {...data} manages={manages} onChanged={reload} />}
      </ResourceView>
    </KraalPage>
  );
}

type KnownSection = NonNullable<RosterMember["section"]>;
interface LoadedProps {
  type: DocumentType;
  sections: readonly KnownSection[];
  versions: readonly TextVersion[];
  manages: boolean;
  onChanged: () => void;
}

function Loaded({ type, sections, versions, manages, onChanged }: LoadedProps) {
  const t = useTexts();
  const [done, setDone] = useState<string>();
  return (
    <div className="flex flex-col gap-5 desktop:gap-4">
      <DoneNotice text={done} />
      {type.archived && (
        <Notice>
          <p>{t(isSigned(type) ? "types.archived.signed" : "types.archived")}</p>
        </Notice>
      )}
      <PageLayout
        // What is signed is its text; of the rest there is nothing else to look at than how it is.
        summary={isSigned(type) && <HowItIs type={type} sections={sections} />}
        actions={
          manages ? (
            <Shelving
              type={type}
              onDone={(text) => {
                setDone(text);
                onChanged();
              }}
            />
          ) : (
            <p className="text-ink-soft">{t("types.readOnly")}</p>
          )
        }
      >
        {isSigned(type) ? (
          <TypeText type={type} versions={versions} reach={reachesAdults(type.appliesTo, sections)} canWrite={manages && !type.archived} />
        ) : (
          <HowItIs type={type} sections={sections} />
        )}
      </PageLayout>
    </div>
  );
}

function HowItIs({ type, sections }: { type: DocumentType; sections: readonly Choice[] }) {
  const t = useTexts();
  const { documentClass, category, answerKind, appliesTo, reviewer, validity, mandatory, explanation } = type;
  return (
    <Section level={2} title={t("types.how")}>
      <Facts
        facts={[
          { label: t("types.form.class"), value: t(`types.class.${documentClass}`) },
          answerKind ? { label: t("types.answer"), value: t(`types.answer.${answerKind}`) } : { label: t("types.category"), value: t(`types.category.${category}`) },
          { label: t("types.for"), value: sectionsText(t, appliesTo, sections) },
          { label: t("types.mandatory"), value: t(mandatory ? "common.yes" : "common.no") },
          { label: t(isSigned(type) ? "types.form.requester" : "types.reviewer"), value: t(`types.reviewer.${reviewer}`) },
          { label: t("types.validity"), value: t(`types.validity.${validity}`) },
        ]}
      />
      <Facts facts={[{ label: t("types.explanation"), value: <span className="whitespace-pre-line">{explanation}</span> }]} />
    </Section>
  );
}

/** Archiving, and using it again. Nothing is ever deleted. */
function Shelving({ type, onDone }: { type: DocumentType; onDone: (text: string) => void }) {
  const t = useTexts();
  const [isAsking, setIsAsking] = useState(false);
  const way = type.archived ? "restore" : "archive";
  return (
    <>
      <Button size="lg" className="w-full tablet:max-desktop:w-auto tablet:max-desktop:self-start" onClick={() => setIsAsking(true)}>
        {t(`types.${way}`)}
      </Button>
      <ReviewDialog isOpen={isAsking} onOpenChange={setIsAsking}>
        <DecisionForm
          title={t(`types.${way}.title`, { name: type.name })}
          description={t(`types.${way}.text`)}
          confirmLabel={t(`types.${way}`)}
          onConfirm={async () => {
            await documentTypes.change(type.id, { archived: !type.archived });
            onDone(t(`types.${way}.done`));
          }}
          onDone={() => setIsAsking(false)}
        />
      </ReviewDialog>
    </>
  );
}
