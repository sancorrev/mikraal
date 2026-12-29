"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { ChangeToSave } from "@/lib/renewal/load";

interface Memory {
  /** Sent from 28 or 30 and not saved in the renewal yet. */
  sent: readonly ChangeToSave[];
  /** Whose documents were sent from the renewal: their step is still shown, to say so. */
  documents: readonly string[];
  changeSent: (changes: readonly ChangeToSave[]) => void;
  documentSent: (memberIds: readonly string[]) => void;
  /** Already saved in the renewal. */
  settled: (changes: readonly ChangeToSave[]) => void;
}
const nothing = () => undefined;
const MemoryContext = createContext<Memory>({ sent: [], documents: [], changeSent: nothing, documentSent: nothing, settled: nothing });

/**
 * What the screens that change something tell the renewal (32) before going back to it. Only in memory, and only which
 * request it was, never what it says: another group or signing out takes it away.
 */
export function RenewalMemory({ children }: { children: ReactNode }) {
  const [sent, setSent] = useState<readonly ChangeToSave[]>([]);
  const [documents, setDocuments] = useState<readonly string[]>([]);
  const changeSent = useCallback(
    (changes: readonly ChangeToSave[]) => setSent((all) => [...all.filter((x) => !changes.some((c) => c.memberId === x.memberId && c.step === x.step)), ...changes]),
    [],
  );
  const documentSent = useCallback((ids: readonly string[]) => setDocuments((all) => [...new Set([...all, ...ids])]), []);
  const settled = useCallback((changes: readonly ChangeToSave[]) => setSent((all) => all.filter((x) => !changes.includes(x))), []);
  const value = useMemo(() => ({ sent, documents, changeSent, documentSent, settled }), [sent, documents, changeSent, documentSent, settled]);
  return <MemoryContext.Provider value={value}>{children}</MemoryContext.Provider>;
}
export const useRenewalMemory = () => useContext(MemoryContext);
