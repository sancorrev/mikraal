"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { useLocale, useT } from "@/components/Locale";
import { joinNames } from "@/lib/people";
import { RENEWAL } from "@/lib/renewal/places";
import type { Overtaken, Problem, Saved, ToSave } from "@/lib/renewal/save";
import type { RenewalMember } from "@/lib/renewal/types";
import { useStepNav } from "@/lib/step-nav";
import { useRenewal } from "./RenewalProvider";

const PROBLEM: Record<Exclude<Problem, "moved">, MessageKey> = {
  offline: "renewal.failed.offline",
  server: "renewal.failed.server",
  "text-changed": "sign.changed",
  "not-opened": "renewal.notOpened",
  wrong: "renewal.failed.server",
  busy: "renewal.retryMine",
};

/**
 * Saving a step from its screen: one at a time, so a double press does nothing. What did not arrive is said with names,
 * and pressing again only sends that. If somebody else answered the same meanwhile, `overtaken` has what they said.
 */
export function useSaving() {
  const t = useT();
  const locale = useLocale();
  const nav = useStepNav();
  const { save, nextAfter, again } = useRenewal();
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [overtaken, setOvertaken] = useState<Overtaken[]>([]);

  /** The renewal is not as it was on screen: closed, finished by somebody else, or the group changed something. */
  const startAgain = () => {
    nav.land(RENEWAL);
    again();
  };
  const onTo = (newer: readonly RenewalMember[]) => nav.forward(nextAfter(newer));

  /** What to do with the outcome of anything that writes. Says whether everything went well. `onOtherText`, for a signature. */
  const settle = (wanted: readonly Pick<ToSave, "member">[], outcome: Saved, onOtherText?: () => void): boolean => {
    setOvertaken(outcome.overtaken);
    if (outcome.problem === "moved") {
      startAgain();
      return false;
    }
    if (outcome.problem === "text-changed" && onOtherText) {
      onOtherText();
      return false;
    }
    if (outcome.problem) {
      const names = (of: readonly Pick<ToSave, "member">[]) => joinNames(locale, of.map((w) => w.member.member.name));
      const saved = wanted.filter((w) => outcome.saved.includes(w.member.member.id));
      const left = wanted.filter((w) => !outcome.saved.includes(w.member.member.id));
      const passing = outcome.problem === "offline" || outcome.problem === "server";
      setProblem(saved.length > 0 && passing ? t("renewal.failed.some", { saved: names(saved), left: names(left) }) : t(PROBLEM[outcome.problem]));
      return false;
    }
    return outcome.overtaken.length === 0;
  };

  /** Runs only one at a time. */
  const alone = async <T,>(work: () => Promise<T>): Promise<T | undefined> => {
    if (busy.current) return undefined;
    busy.current = true;
    setSending(true);
    setProblem(undefined);
    try {
      return await work();
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  /** `done`, with what came back, if all of it was saved. Without it, on to what follows. */
  const send = (wanted: readonly ToSave[], done: (newer: readonly RenewalMember[]) => void = onTo, onOtherText?: () => void) =>
    alone(async () => {
      if (wanted.length === 0) return done([]);
      const outcome = await save(wanted);
      if (settle(wanted, outcome, onOtherText)) done(outcome.members);
    });

  return { sending, problem, setProblem, overtaken, setOvertaken, send, settle, alone, onTo };
}
export type Saving = ReturnType<typeof useSaving>;
