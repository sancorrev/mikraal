"use client";

import { useRef } from "react";
import { asApiError } from "@/lib/api/errors";
import { invitations } from "@/lib/families";
import { Overtaken } from "@/lib/requests/overtaken";
import { CannotDo } from "../review/CannotDo";
import { DecisionForm } from "../review/DecisionForm";
import { useTexts } from "../Texts";

/** An invitation that is still open, and whose it is. */
export interface Cancellable {
  id: string;
  name: string;
  email: string;
}

interface CancelFormProps {
  open: readonly Cancellable[];
  onDone: (text: string) => void;
  onOvertaken: () => void;
}

/** One press and a yes: closing a door has to be easy. */
export function CancelForm({ open, onDone, onOvertaken }: CancelFormProps) {
  const t = useTexts();
  // One by one, because the contract has no way of cancelling several. What is done is not asked again after a failure.
  const settled = useRef(new Map<string, "cancelled" | "gone">());
  const [first] = open;
  if (!first) return <CannotDo title={t("uninvite.selected")} text={t("uninvite.nobody")} />;
  const isOne = open.length === 1;
  const words = { name: first.name, count: open.length };
  const cancelledSoFar = () => [...settled.current.values()].filter((one) => one === "cancelled").length;

  async function cancelAll() {
    for (const { id } of open) {
      if (settled.current.has(id)) continue;
      try {
        await invitations.cancel(id);
        settled.current.set(id, "cancelled");
      } catch (error) {
        if (!["conflict", "not-found"].includes(asApiError(error).code)) throw error;
        settled.current.set(id, "gone");
      }
    }
    const cancelled = cancelledSoFar();
    if (cancelled < open.length) throw new Overtaken(cancelled === 0 ? t("uninvite.gone") : t("uninvite.some", { count: cancelled }));
  }

  return (
    <DecisionForm
      title={t(isOne ? "uninvite.title.one" : "uninvite.title.many", words)}
      description={t("uninvite.text")}
      confirmLabel={t(isOne ? "uninvite.confirm.one" : "uninvite.confirm.many", words)}
      onConfirm={cancelAll}
      onDone={() => onDone(t(isOne ? "uninvite.done.one" : "uninvite.done.many", words))}
      onOvertaken={onOvertaken}
    >
      <ul className="flex flex-col gap-3">
        {open.map(({ id, name, email }) => (
          <li key={id} className="flex flex-col wrap-anywhere">
            <span className="text-strong">{name}</span>
            <span className="text-small">{email}</span>
          </li>
        ))}
      </ul>
    </DecisionForm>
  );
}
