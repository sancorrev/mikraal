import { fake } from "@/lib/fake/route";
import { home } from "@/lib/fake/family/home";

export async function GET(request: Request) {
  const memberId = new URL(request.url).searchParams.get("memberId") ?? undefined;
  return fake(request, (session) => home(session, memberId));
}
