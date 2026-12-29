"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import { Button, ButtonLink } from "@/components/ui";
import { invitationsApi } from "@/lib/invitations/client";
import { useAccessState } from "@/lib/useAccessState";
import { Closed } from "./Closed";
import { Waiting } from "./WithInvitation";

/** 22 · «Tengo una invitación»: the one there is, or that there is none for this email. */
export function AnyInvitation() {
  const { state, failed, retry } = useAccessState(["signed-in"]);
  if (state) return <Look email={state.email ?? ""} />;
  return <Waiting error={failed} loading={failed === undefined} retry={retry} />;
}

function Look({ email }: { email: string }) {
  const t = useT();
  const router = useRouter();
  const { data, error, loading, reload } = useLoaded("invitations", invitationsApi.pending, { watch: true });
  const first = data?.[0]?.id;
  useEffect(() => {
    if (first) router.replace(`/invitaciones/${first}`);
  }, [first, router]);
  if (!data || first || error !== undefined) return <Waiting error={error} loading={error === undefined || loading} retry={reload} />;
  return (
    <Closed
      refusal="none"
      email={email}
      actions={
        <>
          <Button trailing="reload" aria-busy={loading} onClick={reload}>{loading ? t("common.busy") : t("invitation.lookAgain")}</Button>
          <ButtonLink href="/buscar-grupo" kind="quiet" center>{t("home.findGroup")}</ButtonLink>
        </>
      }
    />
  );
}
