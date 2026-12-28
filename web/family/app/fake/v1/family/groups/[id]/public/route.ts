import { fake } from "@/lib/fake/route";
import { groupProfile } from "@/lib/fake/groups";
import { Problem, requireVerified } from "@/lib/fake/server";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: groupId } = await params;
  return fake(request, (id) => {
    requireVerified(id);
    const group = groupProfile(groupId);
    // A link-only or unknown group answers the same.
    if (!group) throw new Problem(404, "not-found");
    return group;
  });
}
