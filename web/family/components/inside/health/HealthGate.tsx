"use client";

import type { ReactNode } from "react";
import { NotAllowed } from "@/components/inside/NotAllowed";
import { Private } from "@/components/inside/Private";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { SquareLink } from "@/components/ui";
import { healthApi } from "@/lib/health/client";
import type { HealthRecord } from "@/lib/health/types";
import { ApiError } from "@/lib/http";
import { whoseOf, type Whose } from "@/lib/whose";
import u from "@/components/inside/inside.module.css";

/**
 * Before any screen with health data: whose it is and whether the account can see it. Nothing of health is asked for until
 * that is known, and each person's is another screen, so an answer that comes late has nowhere to be shown.
 */
export function HealthGate({ place, back, children }: { place: string; back: string; children: (whose: Whose) => ReactNode }) {
  const { data: whose, error, loading, reload } = useLoaded(place, () => whoseOf(place), { forget: true });
  if (!whose) return <Waiting back={back} error={loading ? undefined : error} retry={reload} />;
  if (!whose.myRights.includes("view")) return <NoRight whose={whose} back={back} />;
  return <Private key={whose.id}>{children(whose)}</Private>;
}

/** The record, only while its screen is open: it is asked for when it opens and when the person comes back to the app. */
export function useHealthRecord(whose: Whose, watch = true) {
  const locale = useLocale();
  return useLoaded<HealthRecord>(`${whose.place}/${locale}`, () => healthApi.record(whose.place, locale), { watch, forget: true });
}

/** While health data loads, or why it did not. */
export function HealthMissing({ whose, back, loaded }: { whose: Whose; back: string; loaded: { error?: unknown; loading: boolean; reload: () => void } }) {
  if (loaded.error instanceof ApiError && loaded.error.code === "missing-right") return <NoRight whose={whose} back={back} />;
  return <Waiting back={back} error={loaded.loading ? undefined : loaded.error} retry={loaded.reload} />;
}

function Waiting({ back, error, retry }: { back: string; error: unknown; retry: () => void }) {
  const t = useT();
  return (
    <main className={u.page}>
      <div className={u.closeOnly}><SquareLink href={back} label={t("common.back")} /></div>
      {error === undefined ? <Loading /> : <LoadFailed error={error} retry={retry} messages={{ "not-found": "child.notFound", "not-a-holder": "child.notFound" }} />}
    </main>
  );
}

/** 27, without the right to see it. */
function NoRight({ whose, back }: { whose: Whose; back: string }) {
  const t = useT();
  return <NotAllowed title={t("health.notAllowed")} help={whose.isMe ? t("health.notAllowed.short") : t("health.notAllowed.help", { name: whose.name })} back={back} />;
}
