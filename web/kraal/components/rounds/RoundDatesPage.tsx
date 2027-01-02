"use client";

import { useCallback } from "react";
import { ROUTES } from "@/lib/navigation/routes";
import { rounds } from "@/lib/rounds";
import { roundHref } from "@/lib/rounds/routes";
import { useResource } from "@/lib/use-resource";
import { KraalPage } from "../frame/KraalPage";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { RoundForm } from "./RoundForm";
import { RoundOver } from "./RoundOver";

/** Until the renewal is opened, its dates and places can change. */
export function RoundDatesPage({ id }: { id: string }) {
  const t = useTexts();
  const [round, reload] = useResource(useCallback((signal: AbortSignal) => rounds.one(id, signal), [id]));
  const name = round.status === "ready" ? t("rounds.named", { round: round.data.name }) : t("rounds.round");
  return (
    <KraalPage title={t("rounds.dates.change")} trail={[{ label: t("nav.roster"), href: ROUTES.roster }, { label: name, href: roundHref(id) }]}>
      <ResourceView resource={round} onRetry={reload}>
        {(data) => (data.status === "planned" && !data.renewalOpenedAt ? <RoundForm from={{ round: data }} back={roundHref(id)} /> : <RoundOver round={data} />)}
      </ResourceView>
    </KraalPage>
  );
}
