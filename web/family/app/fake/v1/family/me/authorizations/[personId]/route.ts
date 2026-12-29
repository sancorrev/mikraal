import { fake } from "@/lib/fake/route";
import { authorize } from "@/lib/fake/family/people";

export async function PUT(request: Request, { params }: { params: Promise<{ personId: string }> }) {
  const { personId } = await params;
  return fake(request, (session, body) => authorize(session, personId, body));
}
