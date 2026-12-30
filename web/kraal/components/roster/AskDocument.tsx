"use client";

import { useCallback, useRef, useState } from "react";
import { asApiError } from "@/lib/api/errors";
import type { Translate } from "@/lib/i18n";
import { decide, Overtaken } from "@/lib/requests/overtaken";
import { roster } from "@/lib/roster";
import { ASK_AT_MOST, familiesOf, unreachable } from "@/lib/roster/asking";
import type { RequestOption, RosterMember } from "@/lib/roster/types";
import { useResource } from "@/lib/use-resource";
import { uuidv7 } from "@/lib/uuid";
import { SelectField } from "../ChoiceField";
import { Notice } from "../Notice";
import { CannotDo } from "../review/CannotDo";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { ResourceView } from "../states/ResourceView";
import { useTexts, useTextsLocale } from "../Texts";
import { Button, type ButtonProps } from "../ui/button";
import { DialogTitle } from "../ui/dialog";

interface AskingProps {
  members: readonly RosterMember[];
  /** Who has been asked: whoever had it already has not. */
  onAsked: (memberIds: readonly string[]) => void;
  /** The roster on screen is no longer how things are. */
  onOvertaken: () => void;
}

/** Asking several families for the same document: a button of the selection, and its dialog. */
export function AskDocument({ members, variant, onAsked, onOvertaken }: AskingProps & Pick<ButtonProps, "variant">) {
  const t = useTexts();
  const [isOpen, setIsOpen] = useState(false);
  const isNobody = members.length === 0;
  return (
    <>
      <Button size="sm" variant={variant} aria-disabled={isNobody} onClick={() => !isNobody && setIsOpen(true)}>
        {t("ask.open")}
      </Button>
      <ReviewDialog isOpen={isOpen} onOpenChange={setIsOpen}>
        <Asking
          members={members}
          onAsked={(asked) => {
            setIsOpen(false);
            onAsked(asked);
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

function Asking({ members, ...then }: AskingProps) {
  const t = useTexts();
  // The dialog keeps the ones it was opened with.
  const [chosen] = useState(members);
  const isTooMany = chosen.length > ASK_AT_MOST;
  const [options, reload] = useResource(
    useCallback(async (signal: AbortSignal) => (isTooMany ? [] : roster.requestOptions(chosen.map(({ id }) => id), signal)), [chosen, isTooMany]),
  );
  const cannot = (text: string) => <CannotDo title={t("ask.title")} text={text} />;
  if (isTooMany) return cannot(t("ask.tooMany", { max: ASK_AT_MOST }));
  if (options.status === "failed" && options.problem.code === "not-found") return cannot(t("ask.notInView"));
  if (options.status !== "ready") {
    return (
      <>
        <DialogTitle>{t("ask.title")}</DialogTitle>
        <ResourceView resource={options} onRetry={reload}>{() => null}</ResourceView>
      </>
    );
  }
  if (options.data.length === 0) return cannot(t("ask.none"));
  const first = options.data.find(isNeeded);
  return first ? <AskForm {...then} members={chosen} options={options.data} first={first} /> : cannot(t("ask.allSettled"));
}

const isNeeded = ({ memberIds }: RequestOption) => memberIds.length > 0;
const isSigned = ({ documentClass }: RequestOption) => documentClass === "read-and-sign";

/** «Tarjeta sanitaria (falta a 1)», short because on a phone it is cut. Of a single person, only what they do not need says anything more. */
function optionLabel(t: Translate, option: RequestOption): string {
  const { name, memberIds, settledMemberIds } = option;
  if (!isNeeded(option)) return t(isSigned(option) ? "ask.option.signed" : "ask.option.delivered", { name });
  return memberIds.length + settledMemberIds.length === 1 ? name : t("ask.option.needed", { name, count: memberIds.length });
}

interface AskFormProps extends AskingProps {
  options: readonly RequestOption[];
  first: RequestOption;
}

function AskForm({ members, options, first, onAsked, onOvertaken }: AskFormProps) {
  const t = useTexts();
  // An id for each document chosen: the server takes it as the same request however many times it arrives.
  const [{ chosen, id }, setChosen] = useState(() => ({ chosen: first, id: uuidv7() }));
  const asked = useRef<readonly string[]>([]);
  const among = (ids: readonly string[]) => members.filter((member) => ids.includes(member.id));
  const reached = among(chosen.memberIds);
  const families = familiesOf(reached);
  const alone = unreachable(families);

  async function ask() {
    try {
      await decide(
        async () => {
          asked.current = await roster.askFor({ id, documentTypeId: chosen.documentTypeId, memberIds: chosen.memberIds });
          if (asked.current.length === 0) throw new Overtaken(t("ask.settledNow"));
        },
        async () => t("ask.archived"),
      );
    } catch (error) {
      if (!(error instanceof Overtaken) && asApiError(error).code === "not-found") throw new Overtaken(t("ask.notAll"));
      throw error;
    }
  }

  return (
    <DecisionForm title={t("ask.title")} description={t("ask.text")} confirmLabel={t("ask.confirm")} onConfirm={ask} onDone={() => onAsked(asked.current)} onOvertaken={onOvertaken}>
      <SelectField
        label={t("ask.type")}
        options={options.map((option) => ({ id: option.documentTypeId, label: optionLabel(t, option), isDisabled: !isNeeded(option) }))}
        value={chosen.documentTypeId}
        onChange={(typeId) => setChosen({ chosen: options.find(({ documentTypeId }) => documentTypeId === typeId)!, id: uuidv7() })}
      />
      <div className="flex flex-col gap-1">
        <p className="text-strong">
          {t(families.length === 1 ? "ask.families.one" : "ask.families.many", {
            count: families.length,
            people: t(reached.length === 1 ? "ask.people.one" : "ask.people.many", { count: reached.length }),
          })}
        </p>
        <LeftOut option={chosen} members={among(chosen.settledMemberIds)} />
      </div>
      {alone > 0 && (
        <Notice>
          <p>{t(alone === 1 ? "ask.unreachable.one" : "ask.unreachable.many", { count: alone })}</p>
        </Notice>
      )}
    </DecisionForm>
  );
}

const NAMED_AT_MOST = 3;

/** Who is not asked for it, and why: whoever chose them has to know that nothing is sent to them. */
function LeftOut({ option, members }: { option: RequestOption; members: readonly RosterMember[] }) {
  const t = useTexts();
  const locale = useTextsLocale();
  if (members.length === 0) return null;
  const named = members.length > NAMED_AT_MOST + 1 ? members.slice(0, NAMED_AT_MOST) : members;
  const names = named.map(({ name, surnames }) => `${name} ${surnames}`);
  const others = members.length - named.length;
  const who = new Intl.ListFormat(locale, { type: "conjunction" }).format(others > 0 ? [...names, t("ask.more", { count: others })] : names);
  const done = isSigned(option) ? "signed" : "delivered";
  return <p className="text-small text-ink-soft">{t(`ask.left.${done}.${members.length === 1 ? "one" : "many"}`, { who })}</p>;
}
