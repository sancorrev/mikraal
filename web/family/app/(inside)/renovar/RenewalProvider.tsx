"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CloseLink } from "@/components/inside/CloseLink";
import { NotAllowed } from "@/components/inside/NotAllowed";
import { useRenewalMemory } from "@/components/inside/RenewalMemory";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { renewalApi } from "@/lib/renewal/client";
import { ableWith, openRenewal, writer, type OpenRenewal } from "@/lib/renewal/load";
import { RENEWAL, STEP_PLACE } from "@/lib/renewal/places";
import { completeAll, saveStep, withNewer, type Saved, type ToSave } from "@/lib/renewal/save";
import { answerable, continuing, stepsShown, whereNow, type Able } from "@/lib/renewal/steps";
import type { FamilyRenewal, RenewalMember, RenewalStepName } from "@/lib/renewal/types";
import { useStepNav } from "@/lib/step-nav";
import u from "@/components/inside/inside.module.css";

interface Renewing {
  renewal: FamilyRenewal;
  records: OpenRenewal["records"];
  able: Able;
  /** Without «summary», which is always the last one. */
  steps: readonly RenewalStepName[];
  /** Forgets what there was and asks the server again. */
  again: () => void;
  /** Saves and shows what came back. */
  save: (wanted: readonly ToSave[]) => Promise<Saved>;
  complete: (members: readonly RenewalMember[]) => Promise<Saved>;
  /** The address of what follows, after something was saved. */
  nextAfter: (newer: readonly RenewalMember[]) => string;
}
const RenewalContext = createContext<Renewing | undefined>(undefined);

export function useRenewal() {
  const renewing = useContext(RenewalContext);
  if (!renewing) throw new Error("useRenewal outside RenewalProvider");
  return renewing;
}

/** A step opened with its address when there is nothing to answer in it: the first page says how the renewal is. */
function Gate({ renewal, children }: { renewal: FamilyRenewal; children: ReactNode }) {
  const at = usePathname();
  const { land } = useStepNav();
  const left = at === STEP_PLACE.decision ? answerable(renewal.members) : continuing(renewal.members);
  const inside = at === RENEWAL || (renewal.open && left.length > 0);
  useEffect(() => {
    if (!inside) land(RENEWAL);
  }, [inside, land]);
  return inside ? children : null;
}

/**
 * The renewal of the active group. Under somebody who is answering it does not change by itself: whether somebody else
 * was faster is known when saving. Its first page, where nothing is written, does follow it.
 */
export function RenewalProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const locale = useLocale();
  const { sent, documents, settled } = useRenewalMemory();
  const [asked, setAsked] = useState(0);
  const atStart = usePathname() === RENEWAL;
  const { data, error, loading, reload, replace } = useLoaded(
    `${locale}/${asked}`,
    async () => {
      const opened = await openRenewal(locale, sent);
      settled(sent);
      return opened;
    },
    { watch: atStart, forget: true },
  );
  const again = useCallback(() => setAsked((n) => n + 1), []);

  const renewing = useMemo((): Renewing | undefined => {
    if (!data?.renewal) return undefined;
    const { renewal, records } = data;
    const able = ableWith(records);
    const newest = (saved: Saved) => {
      if (saved.members.length > 0) replace({ records, renewal: withNewer(renewal, saved.members) });
      return saved;
    };
    return {
      renewal,
      records,
      able,
      steps: stepsShown(renewal.members, able, documents.length > 0),
      again,
      save: async (wanted) => newest(await saveStep(wanted, writer(locale))),
      complete: async (members) => newest(await completeAll(members, renewalApi.complete)),
      nextAfter: (newer) => {
        const { at } = whereNow(withNewer(renewal, newer).members, able);
        return at === "waiting" || at === "finished" ? RENEWAL : STEP_PLACE[at];
      },
    };
  }, [data, documents, again, replace, locale]);

  if (!data) {
    return (
      <main className={u.page}>
        <div className={u.closeOnly}><CloseLink href="/inicio" /></div>
        {error === undefined || loading ? <Loading /> : <LoadFailed error={error} retry={reload} />}
      </main>
    );
  }
  if (!renewing) return <NotAllowed title={t("renewal.none")} help={t("renewal.none.help")} back="/inicio" />;
  return <RenewalContext.Provider value={renewing}><Gate renewal={renewing.renewal}>{children}</Gate></RenewalContext.Provider>;
}
