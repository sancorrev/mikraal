import { sendProof } from "@/lib/fake/family/payments";
import { fake } from "@/lib/fake/route";

export async function POST(request: Request, { params }: { params: Promise<{ id: string; proofId: string }> }) {
  const { id, proofId } = await params;
  return fake(request, (session) => sendProof(session, id, proofId));
}
