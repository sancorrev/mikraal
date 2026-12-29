import { chooseFamily } from "@/lib/fake/family/state";
import { publishNewVersion } from "@/lib/fake/family/signatures";
import { isFamily } from "@/lib/fake/family/names";
import { meanwhile } from "@/lib/fake/family/renewal";
import { fake } from "@/lib/fake/route";
import { Problem } from "@/lib/fake/server";

/** Not in the contract: chooses the invented family of this account, publishes another version of a text, or does in its renewal what somebody else would. */
export async function POST(request: Request) {
  return fake(request, (session, { family, newVersionOf, renewal }) => {
    if (typeof newVersionOf === "string") return publishNewVersion(session, newVersionOf);
    if (renewal && typeof renewal === "object") return meanwhile(session, renewal);
    if (!isFamily(family)) throw new Problem(400, "invalid-data");
    chooseFamily(session, family);
  });
}
