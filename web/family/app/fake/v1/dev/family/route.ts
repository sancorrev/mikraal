import { activityMeanwhile } from "@/lib/fake/family/activities";
import { groupDoes } from "@/lib/fake/family/board";
import { chooseFamily } from "@/lib/fake/family/state";
import { publishNewVersion } from "@/lib/fake/family/signatures";
import { isFamily } from "@/lib/fake/family/names";
import { paymentMeanwhile } from "@/lib/fake/family/payments";
import { meanwhile } from "@/lib/fake/family/renewal";
import { fake } from "@/lib/fake/route";
import { Problem } from "@/lib/fake/server";

/** Not in the contract: chooses the invented family of this account, publishes another version of a text, or does what somebody else would in its renewal, on the board, in an activity or with a payment. */
export async function POST(request: Request) {
  return fake(request, (session, { family, newVersionOf, renewal, board, activity, payment }) => {
    if (typeof newVersionOf === "string") return publishNewVersion(session, newVersionOf);
    if (renewal && typeof renewal === "object") return meanwhile(session, renewal);
    if (board && typeof board === "object") return groupDoes(session, board);
    if (activity && typeof activity === "object") return activityMeanwhile(session, activity);
    if (payment && typeof payment === "object") return paymentMeanwhile(session, payment);
    if (!isFamily(family)) throw new Problem(400, "invalid-data");
    chooseFamily(session, family);
  });
}
