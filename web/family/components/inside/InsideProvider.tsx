"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AccessState } from "@/lib/access";
import { childrenApi } from "@/lib/children/client";
import { contextsApi } from "@/lib/contexts/client";
import type { MyContexts } from "@/lib/contexts/types";
import { ownRecordApi } from "@/lib/me/client";
import { useAccessState } from "@/lib/useAccessState";
import { ChooseGroup } from "./ChooseGroup";
import { HomeLoading } from "./loading";
import { RenewalMemory } from "./RenewalMemory";
import { ReviewProvider } from "./ReviewProvider";
import { PhoneKeeper } from "./PhoneKeeper";
import { Loading, LoadFailed } from "./states";
import { UnreadProvider } from "./Unread";

export interface InsideGroup {
  id: string;
  name: string;
}

interface Inside {
  account: NonNullable<AccessState["account"]>;
  /** The one the account signs in with. */
  email: string;
  /** The person changed their own details. */
  accountChanged: (account: NonNullable<AccessState["account"]>) => void;
  /** The group being looked at, or none if the account is not family in any. */
  group?: InsideGroup;
  /** Those where the account is family or has its own record. */
  groups: InsideGroup[];
  /** The person opened another group: from here on, everything is that one's. */
  groupChosen: (contexts: MyContexts) => void;
  /** The account has its own record in this group and nobody else's: «Familia» is «Mi ficha». */
  onlyMe: boolean;
  /** Reads the session's groups again: the server said there is no active group. */
  refresh: () => void;
}

const InsideContext = createContext<Inside | undefined>(undefined);

export function useInside() {
  const inside = useContext(InsideContext);
  if (!inside) throw new Error("useInside outside InsideProvider");
  return inside;
}

/** What to do when the server says there is no active group. Nothing outside the provider, as in an invitation. */
export const useRefreshGroups = () => useContext(InsideContext)?.refresh ?? nothing;
const nothing = () => undefined;

const familyGroups = (c: MyContexts): InsideGroup[] =>
  c.contexts.filter((x) => x.family).map((x) => ({ id: x.groupId, name: x.groupName }));

const activeOf = (c: MyContexts) => familyGroups(c).find((g) => g.id === c.activeGroupId);

/**
 * Who is inside and in which group, for every screen after signing in. The active group is the server's session's: with
 * only one it is set without asking; with several, the person chooses (23).
 */
export function InsideProvider({ children }: { children: ReactNode }) {
  const { state, setState, failed, retry } = useAccessState(["signed-in"]);
  const atHome = usePathname() === "/inicio";
  const [contexts, setContexts] = useState<MyContexts>();
  const [error, setError] = useState<unknown>();
  const [attempt, setAttempt] = useState(0);
  const refresh = useCallback(() => setAttempt((a) => a + 1), []);
  /** Goes up when the person opens a group: an answer asked for before that is old, and is let go. */
  const choices = useRef(0);
  const groupChosen = useCallback((chosen: MyContexts) => {
    choices.current++;
    setContexts(chosen);
  }, []);
  const account = state?.account;
  const accountId = account?.id;

  useEffect(() => {
    if (!accountId) return;
    let live = true;
    const asked = choices.current;
    const current = () => live && asked === choices.current;
    setError(undefined);
    (async () => {
      const mine = await contextsApi.mine();
      const [first, ...others] = familyGroups(mine);
      return first && others.length === 0 && !activeOf(mine) ? contextsApi.activate(first.id) : mine;
    })().then(
      (c) => current() && setContexts(c),
      (e: unknown) => current() && setError(e),
    );
    return () => {
      live = false;
    };
  }, [accountId, attempt]);

  // The active group belongs to the session: with several, another tab may have changed it meanwhile.
  const several = contexts ? familyGroups(contexts).length > 1 : false;
  useEffect(() => {
    if (!several) return;
    const visible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [several, refresh]);

  const onlyMe = useOnlyMe(contexts?.activeGroupId);
  const inside = useMemo<Inside | undefined>(
    () =>
      state && account && contexts
        ? {
            account,
            email: state.email ?? "",
            accountChanged: (changed) => setState({ ...state, account: changed }),
            group: activeOf(contexts),
            groups: familyGroups(contexts),
            groupChosen,
            onlyMe,
            refresh,
          }
        : undefined,
    [state, account, setState, contexts, groupChosen, onlyMe, refresh],
  );

  if (!inside) {
    const problem = error ?? failed;
    return <main>{problem === undefined ? (atHome ? <HomeLoading /> : <Loading />) : <LoadFailed error={problem} retry={account ? refresh : retry} />}</main>;
  }
  if (inside.groups.length > 1 && !inside.group) return <ChooseGroup groups={inside.groups} onChosen={groupChosen} />;
  // Another group is another set of data: nothing of the previous one stays on screen.
  return (
    <InsideContext.Provider value={inside}>
      <PhoneKeeper />
      <div key={inside.group?.id} style={{ display: "contents" }}><UnreadProvider><ReviewProvider><RenewalMemory>{children}</RenewalMemory></ReviewProvider></UnreadProvider></div>
    </InsideContext.Provider>
  );
}

/** Asked apart so it never holds a screen back. If it fails, the place keeps its usual name. */
function useOnlyMe(groupId: string | undefined) {
  const [found, setFound] = useState<string>();
  useEffect(() => {
    if (!groupId) return;
    let live = true;
    (async () => (await childrenApi.list()).children.length === 0 && Boolean(await ownRecordApi.view()))().then(
      (only) => live && setFound(only ? groupId : undefined),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [groupId]);
  return Boolean(groupId) && found === groupId;
}
