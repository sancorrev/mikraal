"use client";

import { useRouter } from "next/navigation";
import { ROUTES } from "@/lib/navigation/routes";
import { decide } from "@/lib/requests/overtaken";
import { rounds } from "@/lib/rounds";
import type { Round } from "@/lib/rounds/types";
import { DecisionForm } from "../review/DecisionForm";
import { useTexts } from "../Texts";

const OPENED: ReadonlySet<string> = new Set(["renewal-already-open", "round-not-planned"]);

/** Planned by mistake: nobody has been told, and nobody is now. */
export function CancelRound({ round, onOvertaken }: { round: Round; onOvertaken: () => void }) {
  const t = useTexts();
  const router = useRouter();
  return (
    <DecisionForm
      title={t("rounds.cancel.title", { round: round.name })}
      description={t("rounds.cancel.text")}
      confirmLabel={t("rounds.cancel")}
      backLabel={t("rounds.open.back")}
      onConfirm={() => decide(() => rounds.cancel(round.id), async () => t("rounds.open.overtaken"), OPENED)}
      onDone={() => router.replace(ROUTES.roster)}
      onOvertaken={onOvertaken}
    />
  );
}
