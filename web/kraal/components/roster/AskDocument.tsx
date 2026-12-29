"use client";

import { useCallback, useState } from "react";
import { asApiError } from "@/lib/api/errors";
import { documentTypes } from "@/lib/document-types";
import type { DocumentType } from "@/lib/document-types/types";
import { decide, Overtaken } from "@/lib/requests/overtaken";
import { roster } from "@/lib/roster";
import { ASK_AT_MOST, askable, familiesOf, unreachable } from "@/lib/roster/asking";
import type { RosterMember } from "@/lib/roster/types";
import { useResource } from "@/lib/use-resource";
import { uuidv7 } from "@/lib/uuid";
import { SelectField } from "../ChoiceField";
import { useFrame } from "../frame/FrameContext";
import { Notice } from "../Notice";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { DialogClose, DialogFooter, DialogTitle } from "../ui/dialog";

interface AskDocumentProps {
  members: readonly RosterMember[];
  onAsked: () => void;
  /** The roster on screen is no longer how things are. */
  onOvertaken: () => void;
}

/** Asking several families for the same document: a button of the selection, and its dialog. */
export function AskDocument({ members, onAsked, onOvertaken }: AskDocumentProps) {
  const t = useTexts();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button variant="plain" onClick={() => setIsOpen(true)}>
        {t("ask.open")}
      </Button>
      <ReviewDialog isOpen={isOpen} onOpenChange={setIsOpen}>
        <Asking
          members={members}
          onAsked={() => {
            setIsOpen(false);
            onAsked();
          }}
          onOvertaken={() => {
            setIsOpen(false);
            onOvertaken();
          }}
        />
      </ReviewDialog>
    </>
  );
}

function Asking(props: AskDocumentProps) {
  const t = useTexts();
  const { roles } = useFrame().workspace.person;
  const [types, reload] = useResource(useCallback((signal: AbortSignal) => documentTypes.list(signal), []));
  if (props.members.length > ASK_AT_MOST) return <CannotAsk text={t("ask.tooMany", { max: ASK_AT_MOST })} />;
  if (types.status !== "ready") {
    return (
      <>
        <DialogTitle>{t("ask.title")}</DialogTitle>
        <ResourceView resource={types} onRetry={reload}>{() => null}</ResourceView>
      </>
    );
  }
  const options = askable(types.data, roles, props.members);
  return options[0] ? <AskForm {...props} options={options} first={options[0]} /> : <CannotAsk text={t("ask.none")} />;
}

function CannotAsk({ text }: { text: string }) {
  const t = useTexts();
  return (
    <>
      <DialogTitle>{t("ask.title")}</DialogTitle>
      <p>{text}</p>
      <DialogFooter>
        <DialogClose asChild>
          <Button size="lg">{t("common.close")}</Button>
        </DialogClose>
      </DialogFooter>
    </>
  );
}

function AskForm({ members, options, first, onAsked, onOvertaken }: AskDocumentProps & { options: readonly DocumentType[]; first: DocumentType }) {
  const t = useTexts();
  // An id for each document chosen: the server takes it as the same request however many times it arrives.
  const [{ typeId, id }, setChosen] = useState(() => ({ typeId: first.id, id: uuidv7() }));
  const families = familiesOf(members);
  const alone = unreachable(families);

  async function ask() {
    try {
      await decide(
        () => roster.askFor({ id, documentTypeId: typeId, memberIds: members.map((member) => member.id) }),
        async () => t("ask.archived"),
      );
    } catch (error) {
      if (!(error instanceof Overtaken) && asApiError(error).code === "not-found") throw new Overtaken(t("ask.notAll"));
      throw error;
    }
  }

  return (
    <DecisionForm title={t("ask.title")} description={t("ask.text")} confirmLabel={t("ask.confirm")} onConfirm={ask} onDone={onAsked} onOvertaken={onOvertaken}>
      <SelectField
        label={t("ask.type")}
        options={options.map(({ id: option, name }) => ({ id: option, label: name }))}
        value={typeId}
        onChange={(chosen) => setChosen({ typeId: chosen, id: uuidv7() })}
      />
      <p className="text-strong">
        {t(families.length === 1 ? "ask.families.one" : "ask.families.many", {
          count: families.length,
          people: t(members.length === 1 ? "ask.people.one" : "ask.people.many", { count: members.length }),
        })}
      </p>
      {alone > 0 && <Notice>{t(alone === 1 ? "ask.unreachable.one" : "ask.unreachable.many", { count: alone })}</Notice>}
    </DecisionForm>
  );
}
