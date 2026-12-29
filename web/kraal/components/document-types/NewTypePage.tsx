"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Choice } from "@/lib/choices";
import { documentTypes } from "@/lib/document-types";
import { EMPTY_TYPE, newTypeOf, type TypeDraft } from "@/lib/document-types/draft";
import { typeHref } from "@/lib/document-types/routes";
import { ROUTES } from "@/lib/navigation/routes";
import { useResource } from "@/lib/use-resource";
import { uuidv7 } from "@/lib/uuid";
import { KraalPage } from "../frame/KraalPage";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { OnlyManagers } from "../frame/OnlyManagers";
import { sectionsText } from "./texts";
import { TypeForm } from "./TypeForm";
import { loadSections } from "./use-types";

export function NewTypePage() {
  const t = useTexts();
  return (
    <KraalPage title={t("types.new")} trail={[{ label: t("nav.documents"), href: ROUTES.documents }]}>
      <OnlyManagers>
        <NewType />
      </OnlyManagers>
    </KraalPage>
  );
}

function NewType() {
  const [sections, reload] = useResource(loadSections);
  return (
    <ResourceView resource={sections} onRetry={reload}>
      {(known) => <Form sections={known} />}
    </ResourceView>
  );
}

function Form({ sections }: { sections: readonly Choice[] }) {
  const t = useTexts();
  const router = useRouter();
  // One for each form: sending it twice, or again after losing the answer, creates one.
  const [id] = useState(() => uuidv7());
  const [draft, setDraft] = useState<TypeDraft>(EMPTY_TYPE);
  const [isConfirming, setIsConfirming] = useState(false);
  const type = newTypeOf(id, draft);
  const effect = draft.documentClass === "read-and-sign" ? "sign" : draft.isMandatory ? "mandatory" : "optional";
  return (
    <>
      <TypeForm draft={draft} onChange={setDraft} sections={sections} submitLabel={t("types.create")} onReady={() => setIsConfirming(true)} />
      <ReviewDialog isOpen={isConfirming} onOpenChange={setIsConfirming}>
        <DecisionForm
          title={t("types.create.title", { name: type.name })}
          description={t(`types.create.${effect}`, { sections: sectionsText(t, type.appliesTo, sections) })}
          confirmLabel={t("types.create")}
          onConfirm={async () => void (await documentTypes.create(type))}
          // The form is not somewhere to come back to: it is done.
          onDone={() => router.replace(typeHref(id))}
        />
      </ReviewDialog>
    </>
  );
}
