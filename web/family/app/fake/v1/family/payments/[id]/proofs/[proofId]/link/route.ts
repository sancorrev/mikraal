import { proofLink } from "@/lib/fake/family/payments";
import { fake } from "@/lib/fake/route";

export async function GET(request: Request, { params }: { params: Promise<{ id: string; proofId: string }> }) {
  const { id, proofId } = await params;
  return fake(request, (session) => proofLink(session, id, proofId, new URL(request.url).origin));
}
