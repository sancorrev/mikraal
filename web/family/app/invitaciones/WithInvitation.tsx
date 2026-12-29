"use client";

import type { ReactNode } from "react";
import { CloseLink } from "@/components/inside/CloseLink";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { invitationsApi } from "@/lib/invitations/client";
import { findInvitation, type Refusal } from "@/lib/invitations/find";
import type { PendingInvitation } from "@/lib/invitations/types";
import { useAccessState } from "@/lib/useAccessState";
import { Closed } from "./Closed";
import u from "@/components/inside/inside.module.css";

export interface WithInvitationProps {
  invitation: PendingInvitation;
  /** The server no longer lets it be answered. */
  onRefused: (refusal: Refusal) => void;
}

/**
 * Whoever opens an invitation needs a session, but not a group. Without one, they sign in and come back here. It shows
 * the invitation, or why there is none.
 */
export function WithInvitation({ id, children }: { id: string; children: (props: WithInvitationProps) => ReactNode }) {
  const { state, failed, retry } = useAccessState(["signed-in"]);
  if (state) return <Known id={id} email={state.email ?? ""}>{children}</Known>;
  return <Waiting error={failed} loading={failed === undefined} retry={retry} />;
}

export function Waiting({ error, loading, retry }: { error: unknown; loading: boolean; retry: () => void }) {
  return (
    <main className={u.page} aria-busy={loading}>
      <div className={u.closeOnly}><CloseLink href="/inicio" /></div>
      {loading ? <Loading /> : <LoadFailed error={error} retry={retry} />}
    </main>
  );
}

function Known({ id, email, children }: { id: string; email: string; children: (props: WithInvitationProps) => ReactNode }) {
  const { data, error, loading, reload, replace } = useLoaded(id, () => findInvitation(invitationsApi, id));
  if (!data) return <Waiting error={error} loading={error === undefined || loading} retry={reload} />;
  if ("refusal" in data) return <Closed refusal={data.refusal} email={email} />;
  return children({ invitation: data.invitation, onRefused: (refusal) => replace({ refusal }) });
}
