"use client";

import { shortDate } from "@mikraal/common/formats";
import { useRef, useState } from "react";
import type { Proof } from "@/lib/payments/types";
import { nameOf } from "@/lib/payments/describe";
import { useFrame } from "../frame/FrameContext";
import { Section } from "../Section";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";
import { ProofFile } from "./ProofFile";

/** What the family sent, the last one first. Each is only asked for when it is pressed: opening it is recorded. */
export function ProofsPanel({ paymentId, proofs, name }: { paymentId: string; proofs: readonly Proof[]; name: string }) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const [openId, setOpenId] = useState<string>();
  const button = useRef<HTMLElement>(null);
  return (
    <Section level={2} title={t("payment.proofs")}>
      <ul className="flex flex-col divide-y divide-line">
        {proofs.map((proof) => {
          const date = shortDate(proof.sentAt, timeZone, locale);
          const sent = proof.name && proof.surnames ? t("proofs.sentBy", { who: nameOf({ name: proof.name, surnames: proof.surnames }), date }) : t("proofs.sent", { date });
          return (
            <li key={proof.id} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1 wrap-anywhere">
                <p>{t(`payment.proof.${proof.status}`)}</p>
                <p className="text-small text-ink-soft">{sent}</p>
                {proof.familyMessage && <p className="text-small text-ink-soft">{t("payment.proof.said", { message: proof.familyMessage })}</p>}
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="-mr-button-sm-x"
                aria-label={t("payment.proof.openOne", { date })}
                onClick={(event) => {
                  button.current = event.currentTarget;
                  setOpenId(proof.id);
                }}
              >
                {t("payment.proof.open")}
              </Button>
            </li>
          );
        })}
      </ul>
      {openId && (
        <ProofFile
          key={openId}
          paymentId={paymentId}
          proofId={openId}
          name={t("proofs.file", { name })}
          onClose={() => {
            setOpenId(undefined);
            button.current?.focus();
          }}
        />
      )}
    </Section>
  );
}
