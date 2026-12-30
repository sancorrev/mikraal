"use client";

import { useRef, useState } from "react";
import { asApiError } from "@/lib/api/errors";
import { treasury } from "@/lib/payments";
import { isIban } from "@/lib/payments/describe";
import { LENGTHS } from "@/lib/payments/fee-draft";
import type { GroupAccount } from "@/lib/payments/types";
import { uuidv7 } from "@/lib/uuid";
import { DecisionForm } from "../review/DecisionForm";
import { ShortField } from "../ShortField";
import { useTexts } from "../Texts";

interface ChangeAccountProps {
  account: GroupAccount | undefined;
  onDone: () => void;
  /** It has been too long since they identified themselves. */
  onSignInAgain: () => void;
}

/** The number is always written from scratch: it is where the money of all the families goes. */
export function ChangeAccount({ account, onDone, onSignInAgain }: ChangeAccountProps) {
  const t = useTexts();
  const fields = useRef<HTMLDivElement>(null);
  const [holder, setHolder] = useState(account?.holder ?? "");
  const [iban, setIban] = useState("");
  const [missing, setMissing] = useState<"holder" | "iban">();
  const [id, setId] = useState(() => uuidv7());
  const change = (set: (value: string) => void) => (value: string) => {
    set(value);
    setId(uuidv7());
    setMissing(undefined);
  };

  function save() {
    const gap = !holder.trim() ? "holder" : isIban(iban) ? undefined : "iban";
    setMissing(gap);
    if (gap) {
      fields.current?.querySelector<HTMLElement>(`[data-field="${gap}"] input`)?.focus();
      return undefined;
    }
    return treasury.changeAccount(id, { holder: holder.trim(), iban }).then(onDone, (error: unknown) => {
      if (asApiError(error).code !== "sign-in-again-required") throw error;
      onSignInAgain();
    });
  }

  return (
    <DecisionForm
      title={t(account ? "treasury.change.title" : "treasury.account.add")}
      description={t(account ? "treasury.change.text" : "treasury.change.first")}
      confirmLabel={t(account ? "treasury.account.change" : "treasury.account.add")}
      onConfirm={save}
      onDone={() => undefined}
    >
      <div ref={fields} className="flex flex-col gap-4">
        <ShortField
          field="holder"
          label={t("treasury.holder")}
          value={holder}
          maxLength={LENGTHS.holder}
          isRequired
          missing={missing === "holder" ? t("treasury.change.holder.missing") : undefined}
          onChange={change(setHolder)}
        />
        <ShortField
          field="iban"
          label={t("treasury.iban")}
          value={iban}
          maxLength={LENGTHS.iban}
          isRequired
          missing={missing === "iban" ? t("treasury.change.iban.missing") : undefined}
          onChange={change(setIban)}
        />
      </div>
    </DecisionForm>
  );
}
