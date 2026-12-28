import { fake } from "@/lib/fake/route";
import { text } from "@/lib/fake/family/signatures";

export async function GET(request: Request, { params }: { params: Promise<{ typeId: string }> }) {
  const { typeId } = await params;
  const memberId = new URL(request.url).searchParams.get("memberId") ?? "";
  return fake(request, (session) => text(session, typeId, memberId));
}
