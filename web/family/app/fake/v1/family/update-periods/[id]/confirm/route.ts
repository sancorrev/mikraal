import { fake } from "@/lib/fake/route";
import { confirmUpdatePeriod } from "@/lib/fake/family/update-periods";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session, body) => confirmUpdatePeriod(session, id, body));
}
