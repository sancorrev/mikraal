import { fake } from "@/lib/fake/route";
import { searchGroups } from "@/lib/fake/groups";
import { Problem, requireVerified } from "@/lib/fake/server";

const PAGE = 20;

export async function GET(request: Request) {
  return fake(request, (id) => {
    requireVerified(id);
    const params = new URL(request.url).searchParams;
    const text = params.get("text") ?? "";
    const page = Number(params.get("page") ?? 1);
    if (text.trim().length < 3 || text.length > 80 || !Number.isInteger(page) || page < 1 || page > 50) {
      throw new Problem(400, "invalid-data");
    }
    const found = searchGroups(text);
    return { groups: found.slice((page - 1) * PAGE, page * PAGE), page, hasMore: found.length > page * PAGE };
  });
}
