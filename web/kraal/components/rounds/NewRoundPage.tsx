"use client";

import { CalendarOff } from "lucide-react";
import { ROUTES } from "@/lib/navigation/routes";
import { rounds } from "@/lib/rounds";
import { nextName } from "@/lib/rounds/draft";
import type { Round } from "@/lib/rounds/types";
import { useResource } from "@/lib/use-resource";
import { KraalPage } from "../frame/KraalPage";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { useTexts } from "../Texts";
import { Card } from "../ui/card";
import { RoundForm } from "./RoundForm";

/** The one that is going on, whose members renew, and the last one that is planned, if there is any. */
async function load(signal: AbortSignal): Promise<{ open: Round; last: Round } | undefined> {
  const all = (await rounds.list(signal)).filter(({ status }) => status !== "cancelled");
  const open = all.find(({ status }) => status === "open");
  const last = all.sort((a, b) => b.validTo.localeCompare(a.validTo)).at(0);
  return open && last && { open, last };
}

export function NewRoundPage() {
  const t = useTexts();
  const [from, reload] = useResource(load);
  const name = from.status === "ready" && from.data ? nextName(from.data.last.name) : "";
  return (
    <KraalPage title={name ? t("rounds.prepare.named", { round: name }) : t("rounds.prepare")} trail={[{ label: t("nav.roster"), href: ROUTES.roster }]}>
      <ResourceView resource={from} onRetry={reload}>
        {(data) =>
          data ? (
            <RoundForm from={data} back={ROUTES.roster} />
          ) : (
            <Card>
              <StateMessage icon={CalendarOff} title={t("rounds.none.title")} text={t("rounds.none.text")} />
            </Card>
          )
        }
      </ResourceView>
    </KraalPage>
  );
}
