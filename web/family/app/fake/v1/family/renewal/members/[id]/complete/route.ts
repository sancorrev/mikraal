import { fake } from "@/lib/fake/route";
import { completeRenewal } from "@/lib/fake/family/renewal";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session) => completeRenewal(session, id));
}
