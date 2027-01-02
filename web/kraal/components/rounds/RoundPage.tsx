"use client";

import { Megaphone } from "lucide-react";
import { useCallback, useState } from "react";
import { ROUTES } from "@/lib/navigation/routes";
import { rounds } from "@/lib/rounds";
import type { Round, Tracking } from "@/lib/rounds/types";
import { useResource } from "@/lib/use-resource";
import { plansRounds } from "@/lib/workspace/plans";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";
import { LeavingView } from "./LeavingView";
import { RoundOver } from "./RoundOver";
import { RoundPreview } from "./RoundPreview";
import { TrackingView } from "./TrackingView";

/** Each round has one address: who would renew until it is opened, and how it goes after. */
type Loaded = { round: Round; tracking?: Tracking } | { round?: undefined; tracking: Tracking };

const isRenewing = ({ status, renewalOpenedAt }: Round) => renewalOpenedAt !== undefined && (status === "planned" || status === "open");

export function RoundPage({ id }: { id: string }) {
  const t = useTexts();
  const isPlanner = plansRounds(useFrame().workspace.person.roles);
  const [loaded, reload] = useResource(
    useCallback(
      async (signal: AbortSignal): Promise<Loaded> => {
        if (!isPlanner) return { tracking: await rounds.tracking(id, signal) };
        const round = await rounds.one(id, signal);
        return { round, tracking: isRenewing(round) ? await rounds.tracking(id, signal) : undefined };
      },
      [id, isPlanner],
    ),
  );
  const [isOpening, setIsOpening] = useState(false);
  const data = loaded.status === "ready" ? loaded.data : undefined;
  const isPrepared = data?.round?.preview !== undefined && !data.tracking;
  const name = data?.tracking?.roundName ?? data?.round?.name;
  return (
    <KraalPage
      title={name ? t(data?.tracking ? "renewal.named" : "rounds.named", { round: name }) : t("rounds.round")}
      trail={[{ label: t("nav.roster"), href: ROUTES.roster }]}
      action={isPrepared ? { label: t("rounds.open"), icon: Megaphone, onSelect: () => setIsOpening(true) } : undefined}
    >
      <ResourceView resource={loaded} onRetry={reload}>
        {({ round, tracking }) =>
          !round ? (
            <LeavingView tracking={tracking} />
          ) : tracking ? (
            <TrackingView round={round} tracking={tracking} onChanged={reload} />
          ) : round.status === "planned" && round.preview ? (
            <RoundPreview round={round} preview={round.preview} isOpening={isOpening} onOpeningChange={setIsOpening} onChanged={reload} />
          ) : (
            <RoundOver round={round} />
          )
        }
      </ResourceView>
    </KraalPage>
  );
}
