import { startProof } from "@/lib/fake/family/payments";
import { fake } from "@/lib/fake/route";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session, body) => startProof(session, id, body, new URL(request.url).origin));
}
