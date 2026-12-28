"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AccessState } from "@/lib/access";
import { contextsApi } from "@/lib/contexts/client";
import type { MyContexts } from "@/lib/contexts/types";
import { useAccessState } from "@/lib/useAccessState";
import { ChooseGroup } from "./ChooseGroup";
import { Loading, LoadFailed } from "./states";

export interface InsideGroup {
  id: string;
  name: string;
}

interface Inside {
  account: NonNullable<AccessState["account"]>;
  /** The group being looked at, or none if the account is not family in any. */
  group?: InsideGroup;
  /** Those where the account is family or has its own record. */
  groups: InsideGroup[];
  /** Asks which group to open. Only with more than one. */
  chooseGroup: () => void;
  /** Reads the session's groups again: the server said there is no active group. */
  refresh: () => void;
}

const InsideContext = createContext<Inside | undefined>(undefined);

export function useInside() {
  const inside = useContext(InsideContext);
  if (!inside) throw new Error("useInside outside InsideProvider");
  return inside;
}

const familyGroups = (c: MyContexts): InsideGroup[] =>
  c.contexts.filter((x) => x.family).map((x) => ({ id: x.groupId, name: x.groupName }));

const activeOf = (c: MyContexts) => familyGroups(c).find((g) => g.id === c.activeGroupId);

/**
 * Who is inside and in which group, for every screen after signing in. The active group is the server's session's: with
 * only one it is set without asking; with several, the person chooses (23, a simple version until its part is built).
 */
export function InsideProvider({ children }: { children: ReactNode }) {
  const { state, failed, retry } = useAccessState(["signed-in"]);
  const [contexts, setContexts] = useState<MyContexts>();
  const [error, setError] = useState<unknown>();
  const [choosing, setChoosing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const refresh = useCallback(() => setAttempt((a) => a + 1), []);
  const account = state?.account;
  const accountId = account?.id;

  useEffect(() => {
    if (!accountId) return;
    let live = true;
    setError(undefined);
    (async () => {
      const mine = await contextsApi.mine();
      const [first, ...others] = familyGroups(mine);
      return first && others.length === 0 && !activeOf(mine) ? contextsApi.activate(first.id) : mine;
    })().then(
      (c) => live && setContexts(c),
      (e: unknown) => live && setError(e),
    );
    return () => {
      live = false;
    };
  }, [accountId, attempt]);

  const inside = useMemo<Inside | undefined>(
    () =>
      account && contexts
        ? { account, group: activeOf(contexts), groups: familyGroups(contexts), chooseGroup: () => setChoosing(true), refresh }
        : undefined,
    [account, contexts, refresh],
  );

  if (!inside) {
    const problem = error ?? failed;
    return <main>{problem === undefined ? <Loading /> : <LoadFailed error={problem} retry={account ? refresh : retry} />}</main>;
  }
  if (inside.groups.length > 1 && (choosing || !inside.group)) {
    return (
      <ChooseGroup
        groups={inside.groups}
        onChosen={(c) => {
          setContexts(c);
          setChoosing(false);
        }}
      />
    );
  }
  // Another group is another set of data: nothing of the previous one stays on screen.
  return (
    <InsideContext.Provider value={inside}>
      <div key={inside.group?.id} style={{ display: "contents" }}>{children}</div>
    </InsideContext.Provider>
  );
}
