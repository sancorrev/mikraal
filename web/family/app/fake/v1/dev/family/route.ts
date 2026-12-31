import { activityMeanwhile } from "@/lib/fake/family/activities";
import { groupDoes } from "@/lib/fake/family/board";
import { chooseFamily } from "@/lib/fake/family/state";
import { publishNewVersion } from "@/lib/fake/family/signatures";
import { isFamily } from "@/lib/fake/family/names";
import { orderMeanwhile } from "@/lib/fake/family/orders";
import { paymentMeanwhile } from "@/lib/fake/family/payments";
import { privacyMeanwhile } from "@/lib/fake/family/privacy";
import { meanwhile } from "@/lib/fake/family/renewal";
import { fake } from "@/lib/fake/route";
import { Problem } from "@/lib/fake/server";

/** Not in the contract: chooses the invented family of this account, publishes another version of a text, or does what somebody else would in its renewal, on the board, in an activity, with a payment, with what can be ordered or with a request about its data. */
export async function POST(request: Request) {
  return fake(request, (session, { family, newVersionOf, renewal, board, activity, payment, order, privacy }) => {
    if (typeof newVersionOf === "string") return publishNewVersion(session, newVersionOf);
    if (renewal && typeof renewal === "object") return meanwhile(session, renewal);
    if (board && typeof board === "object") return groupDoes(session, board);
    if (activity && typeof activity === "object") return activityMeanwhile(session, activity);
    if (payment && typeof payment === "object") return paymentMeanwhile(session, payment);
    if (order && typeof order === "object") return orderMeanwhile(session, order);
    if (privacy && typeof privacy === "object") return privacyMeanwhile(session, privacy);
    if (!isFamily(family)) throw new Problem(400, "invalid-data");
    chooseFamily(session, family);
  });
}
