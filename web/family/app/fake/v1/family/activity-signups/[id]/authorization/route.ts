import { authorize } from "@/lib/fake/family/activities";
import { fake } from "@/lib/fake/route";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session, body) => authorize(session, id, body));
}
