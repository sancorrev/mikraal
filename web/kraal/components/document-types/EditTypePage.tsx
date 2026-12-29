"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Choice } from "@/lib/choices";
import { documentTypes } from "@/lib/document-types";
import { changeOf, draftOf, rebased } from "@/lib/document-types/draft";
import { typeHref } from "@/lib/document-types/routes";
import type { DocumentType } from "@/lib/document-types/types";
import { ROUTES } from "@/lib/navigation/routes";
import { Overtaken } from "@/lib/requests/overtaken";
import { KraalPage } from "../frame/KraalPage";
import { Notice } from "../Notice";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { OnlyManagers } from "../frame/OnlyManagers";
import { TypeForm } from "./TypeForm";
import { useType } from "./use-types";

export function EditTypePage({ id }: { id: string }) {
  const t = useTexts();
  const [resource, reload] = useType(id);
  const name = resource.status === "ready" ? resource.data.type.name : t("types.one");
  return (
    <KraalPage
      title={t("types.edit")}
      trail={[{ label: t("nav.documents"), href: ROUTES.documents }, { label: name, href: typeHref(id) }]}
    >
      <OnlyManagers>
        <ResourceView resource={resource} onRetry={reload}>
          {({ type, sections }) => <Form loaded={type} sections={sections} />}
        </ResourceView>
      </OnlyManagers>
    </KraalPage>
  );
}

function Form({ loaded, sections }: { loaded: DocumentType; sections: readonly Choice[] }) {
  const t = useTexts();
  const router = useRouter();
  /** What the changes are made over. */
  const [type, setType] = useState(loaded);
  const [draft, setDraft] = useState(() => draftOf(loaded));
  const [isConfirming, setIsConfirming] = useState(false);
  const [hasNoChange, setHasNoChange] = useState(false);
  const latest = useRef(loaded);

  /** The contract takes no version with the change, so whether somebody else has saved is asked just before. */
  async function save() {
    latest.current = await documentTypes.one(type.id);
    // What was sent before may have arrived, even if its answer was lost.
    const change = changeOf(latest.current, draft);
    if (Object.keys(change).length === 0) return;
    if (latest.current.version !== type.version) throw new Overtaken(t("types.edit.overtaken"));
    await documentTypes.change(type.id, change);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-reading-max">
        <Notice>{t("types.edit.kept")}</Notice>
      </div>
      <TypeForm
        draft={draft}
        onChange={(next) => {
          setDraft(next);
          setHasNoChange(false);
        }}
        sections={sections}
        isFixed
        submitLabel={t("types.save")}
        onReady={() => {
          const isSame = Object.keys(changeOf(type, draft)).length === 0;
          setHasNoChange(isSame);
          setIsConfirming(!isSame);
        }}
      />
      <p role="status" className="empty:hidden">{hasNoChange && t("types.edit.noChange")}</p>
      <ReviewDialog isOpen={isConfirming} onOpenChange={setIsConfirming}>
        <DecisionForm
          title={t("types.edit.title", { name: type.name })}
          description={t(type.archived ? "types.edit.textArchived" : "types.edit.text")}
          confirmLabel={t("types.save")}
          onConfirm={save}
          onDone={() => router.replace(typeHref(type.id))}
          onOvertaken={() => {
            setDraft(rebased(draft, type, latest.current));
            setType(latest.current);
            setIsConfirming(false);
          }}
        />
      </ReviewDialog>
    </div>
  );
}
