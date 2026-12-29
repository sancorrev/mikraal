import { fake } from "@/lib/fake/route";
import { saveRenewalStep } from "@/lib/fake/family/renewal";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session, body) => saveRenewalStep(session, id, body));
}
