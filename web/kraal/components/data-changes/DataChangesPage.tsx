"use client";

import { dataChanges } from "@/lib/data-changes";
import { fieldName } from "@/lib/data-changes/describe";
import { MemberRequestsPage } from "../requests/MemberRequestsPage";
import { useTexts } from "../Texts";
import { DataChangeDetail } from "./DataChangeDetail";

/** The data the families ask to correct. The list says which ones, not their values. */
export function DataChangesPage() {
  const t = useTexts();
  return (
    <MemberRequestsPage
      area="data-changes"
      load={dataChanges.inbox}
      listLabel={t("dataChanges.list")}
      emptyText={t("dataChanges.empty")}
      describe={({ fields }) => fields.map((field) => fieldName(t, field)).join(", ")}
    >
      {({ id, onSettled }) => <DataChangeDetail id={id} onSettled={onSettled} />}
    </MemberRequestsPage>
  );
}
