import { chooseFamily } from "@/lib/fake/family/state";
import { publishNewVersion } from "@/lib/fake/family/signatures";
import { isFamily } from "@/lib/fake/family/names";
import { fake } from "@/lib/fake/route";
import { Problem } from "@/lib/fake/server";

/** Not in the contract: chooses the invented family of this account, or publishes another version of a text. */
export async function POST(request: Request) {
  return fake(request, (session, { family, newVersionOf }) => {
    if (typeof newVersionOf === "string") return publishNewVersion(session, newVersionOf);
    if (!isFamily(family)) throw new Problem(400, "invalid-data");
    chooseFamily(session, family);
  });
}
