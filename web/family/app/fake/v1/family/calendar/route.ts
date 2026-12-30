import { calendar } from "@/lib/fake/family/activities";
import { fake } from "@/lib/fake/route";

export function GET(request: Request) {
  const asked = new URL(request.url).searchParams;
  return fake(request, (session) => calendar(session, asked.get("from"), asked.get("to"), asked.get("memberId") ?? undefined));
}
