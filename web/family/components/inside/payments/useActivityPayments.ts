"use client";

import type { FamilyActivity } from "@/lib/activities/types";
import { paymentsApi } from "@/lib/payments/client";
import { ofActivity, type ActivityPayments } from "@/lib/payments/describe";
import { everybody } from "@/lib/whose";
import { useLoaded } from "../useLoaded";

const NONE: ActivityPayments = { toPay: [], inReview: [] };

/** What is owed for an activity with a price. It is asked for apart: if it fails, the activity is seen all the same. */
export function useActivityPayments(id: string, activity: FamilyActivity | undefined): ActivityPayments {
  const asks = Boolean(activity?.signUp?.priceCents && activity.members.some((m) => m.signup?.status === "accepted"));
  const { data } = useLoaded(`${id}/${asks}`, async () => (asks ? ofActivity(await paymentsApi.overview(), id) : NONE), { watch: true });
  return asks && data ? data : NONE;
}

const TRIES = 5;
const A_MOMENT = 1000;

/** Just after signing: which of `people` this account pays for, and what is owed. The server takes a moment to ask for it, so it is looked for a few times. */
export function useWhoPays(id: string, people: readonly { id: string }[], asks: boolean) {
  return useLoaded(`${id}/${asks}`, async () => {
    if (!asks) return undefined;
    const payers = (await everybody()).filter((p) => p.myRights.includes("pay") && people.some((x) => x.id === p.id)).map((p) => p.id);
    for (let tries = 1; ; tries++) {
      const { toPay } = ofActivity(payers.length > 0 ? await paymentsApi.overview() : undefined, id);
      if (tries === TRIES || payers.every((x) => toPay.some((p) => p.member.id === x))) return { toPay, payers };
      await new Promise((resolve) => setTimeout(resolve, A_MOMENT));
    }
  });
}
