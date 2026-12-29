import { fake } from "@/lib/fake/route";
import { groupOfLink } from "@/lib/fake/groups";
import { Problem, requireVerified } from "@/lib/fake/server";

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return fake(request, (id) => {
    requireVerified(id);
    const group = groupOfLink(code);
    // One that never existed and one the group has renewed answer the same.
    if (!group) throw new Problem(404, "not-found");
    return group;
  });
}
