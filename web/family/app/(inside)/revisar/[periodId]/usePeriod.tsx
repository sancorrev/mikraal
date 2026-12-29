"use client";

import type { ReactNode } from "react";
import { CloseLink } from "@/components/inside/CloseLink";
import { Loading, LoadFailed } from "@/components/inside/states";
import { childrenApi } from "@/lib/children/client";
import type { SeenGuardian } from "@/lib/children/types";
import { documentsApi } from "@/lib/documents/client";
import type { FamilyDocument } from "@/lib/documents/types";
import { ApiError } from "@/lib/http";
import { ownRecordApi } from "@/lib/me/client";
import { ME } from "@/lib/me/types";
import { updatePeriodsApi } from "@/lib/update-periods/client";
import type { ReviewedData } from "@/lib/update-periods/describe";
import { toAnswer } from "@/lib/update-periods/review";
import type { PeriodMember, UpdatePeriod } from "@/lib/update-periods/types";
import u from "@/components/inside/inside.module.css";
import f from "../../familia/family.module.css";

type Carer = Pick<SeenGuardian, "personId" | "name" | "surnames" | "relationship">;

/** Somebody to answer for, with what the cards say of them. Nothing of health: that is asked for in its own screen. */
export interface Reviewed extends PeriodMember {
  place: string;
  data: ReviewedData;
  carers: Carer[];
  documents: FamilyDocument[];
}

export const placeOf = (m: PeriodMember) => (m.isMe ? ME : m.member.id);

async function reviewed(m: PeriodMember): Promise<Reviewed> {
  const place = placeOf(m);
  const [overview, record] = await Promise.all([documentsApi.of(place), m.isMe ? mine() : childrenApi.record(m.member.id)]);
  return { ...m, place, data: record, carers: "guardians" in record ? record.guardians : record.authorizations, documents: overview.documents };
}
async function mine() {
  const record = await ownRecordApi.view();
  if (!record) throw new ApiError("not-found", 404);
  return record;
}

/** The period, and those the account still has to answer for. Neither, if it is no longer open. */
export async function loadReview(periodId: string): Promise<{ period?: UpdatePeriod; people: Reviewed[] }> {
  const period = await updatePeriodsApi.open(periodId);
  return { period, people: period ? await Promise.all(toAnswer(period).map(reviewed)) : [] };
}

/** While it loads, or why it did not. */
export function Waiting({ back, loaded, children }: { back: string; loaded: { error?: unknown; loading: boolean; reload: () => void }; children?: ReactNode }) {
  const failed = loaded.error !== undefined && !loaded.loading;
  return (
    <main className={u.page}>
      <div className={[u.margin, f.page].join(" ")}><CloseLink href={back} />{children}</div>
      {failed ? <LoadFailed error={loaded.error} retry={loaded.reload} /> : <Loading />}
    </main>
  );
}
