import { overview } from "@/lib/fake/family/payments";
import { fake } from "@/lib/fake/route";

export async function GET(request: Request) {
  const memberId = new URL(request.url).searchParams.get("memberId") ?? undefined;
  return fake(request, (session) => overview(session, memberId));
}
