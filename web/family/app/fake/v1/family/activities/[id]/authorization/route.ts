import { authorization } from "@/lib/fake/family/activities";
import { fake } from "@/lib/fake/route";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const memberId = new URL(request.url).searchParams.get("memberId") ?? "";
  return fake(request, (session) => authorization(session, id, memberId));
}
