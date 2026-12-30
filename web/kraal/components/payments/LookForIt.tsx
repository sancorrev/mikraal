"use client";

import { Copy } from "lucide-react";
import { useState } from "react";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";

/** What to look for in the bank: how much, and the text that comes with it. */
export function LookForIt({ amount, reference }: { amount: string; reference: string }) {
  const t = useTexts();
  const [copied, setCopied] = useState<"proofs.copied" | "proofs.notCopied">();
  // The browser can refuse it: the reference is in view to be copied by hand.
  const copy = async () => setCopied(await navigator.clipboard.writeText(reference).then(() => "proofs.copied" as const, () => "proofs.notCopied" as const));
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-strong">{t("proofs.bank")}</h3>
      <p className="text-small text-ink-soft">{t("proofs.bank.text")}</p>
      <dl className="flex flex-col gap-3">
        <div>
          <dt className="text-label text-ink-soft">{t("payments.amount")}</dt>
          <dd className="text-title tabular-nums">{amount}</dd>
        </div>
        <div>
          <dt className="text-label text-ink-soft">{t("payments.reference")}</dt>
          <dd className="flex items-center justify-between gap-1 text-strong tabular-nums">
            <span className="min-w-0 wrap-anywhere">{reference}</span>
            <Button variant="ghost" size="icon-sm" aria-label={t("proofs.copy")} onClick={() => void copy()}>
              <Copy aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
            </Button>
          </dd>
        </div>
      </dl>
      <p role="status" className="text-small text-ink-soft empty:absolute">
        {copied && t(copied)}
      </p>
    </div>
  );
}
