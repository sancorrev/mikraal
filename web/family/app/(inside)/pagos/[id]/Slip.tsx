"use client";

import { useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { Title } from "@/components/inside/pieces";
import { useLocale, useT } from "@/components/Locale";
import { Icon, Notice } from "@/components/ui";
import { price } from "@/lib/activities/describe";
import { plainAmount, readableIban } from "@/lib/payments/describe";
import type { PaymentAccount, PaymentStatus } from "@/lib/payments/types";
import a from "@/components/inside/activities/activities.module.css";
import p from "@/components/inside/payments/payments.module.css";
import u from "@/components/inside/inside.module.css";

interface Line {
  label: MessageKey;
  copy: MessageKey;
  copied: MessageKey;
  shown: string;
  /** As a bank's form takes it. */
  value: string;
}

/** What is written in the bank, each thing with its own «copy». */
export function Slip({ account, status, amountCents, reference: concept }: { account: PaymentAccount; status: PaymentStatus; amountCents: number; reference: string }) {
  const t = useT();
  const locale = useLocale();
  const [copied, setCopied] = useState<MessageKey>();
  const [failed, setFailed] = useState(false);
  const lines: Line[] = [
    { label: "payment.holder", copy: "payment.copyHolder", copied: "payment.copiedHolder", shown: account.holder, value: account.holder },
    { label: "payment.iban", copy: "payment.copyIban", copied: "payment.copiedIban", shown: readableIban(account.iban), value: account.iban },
    { label: "payment.amount", copy: "payment.copyAmount", copied: "payment.copiedAmount", shown: price(locale, amountCents), value: plainAmount(locale, amountCents) },
  ];
  const reference: Line = { label: "payment.reference", copy: "payment.copyReference", copied: "payment.copiedReference", shown: concept, value: concept };
  const copy = async ({ value, copied: said }: Line) => {
    setFailed(false);
    try {
      await navigator.clipboard.writeText(value);
      setCopied(said);
    } catch {
      setCopied(undefined);
      setFailed(true);
    }
  };
  const button = (line: Line) => (
    <button type="button" aria-label={t(line.copy)} className={[p.copy, copied === line.copied ? p.copied : ""].join(" ")} onClick={() => void copy(line)}>
      <Icon name={copied === line.copied ? "check" : "copy"} />
    </button>
  );
  return (
    <section className={u.section}>
      <Title as="h2" size={27}>{t(status === "rejected" ? "payment.transferData" : "payment.transfer")}</Title>
      <ul className={p.slip}>
        {lines.map((line) => <li key={line.label}><div><small>{t(line.label)}</small><b>{line.shown}</b></div>{button(line)}</li>)}
        <li className={p.reference}><div><small>{t(reference.label)}</small><Title as="b" size={27}>{reference.shown}</Title></div>{button(reference)}</li>
      </ul>
      <p className={copied ? a.semibold : u.help} role="status">{t(copied ?? "payment.referenceHelp")}</p>
      {failed && <Notice>{t("payment.copyFailed")}</Notice>}
    </section>
  );
}
