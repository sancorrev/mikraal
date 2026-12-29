"use client";

import { health } from "@/lib/health";
import { MemberRequestsPage } from "../requests/MemberRequestsPage";
import { useTexts } from "../Texts";
import { HealthChangeDetail } from "./HealthChangeDetail";

/** The changes of the health records. The list says whose and since when, and nothing else. */
export function HealthChangesPage() {
  const t = useTexts();
  return (
    <MemberRequestsPage
      area="health"
      load={health.inbox}
      listLabel={t("healthChanges.list")}
      emptyText={t("healthChanges.empty")}
      describe={() => t("healthChanges.kind")}
    >
      {({ request, onSettled }) => <HealthChangeDetail request={request} onSettled={onSettled} />}
    </MemberRequestsPage>
  );
}
