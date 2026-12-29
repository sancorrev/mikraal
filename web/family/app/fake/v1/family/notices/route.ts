import { notices } from "@/lib/fake/family/board";
import { fake } from "@/lib/fake/route";

export function GET(request: Request) {
  const asked = new URL(request.url).searchParams;
  return fake(request, (session) => notices(session, asked.get("memberId") ?? undefined, asked.get("before") ?? undefined));
}
