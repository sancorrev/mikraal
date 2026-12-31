import { change } from "@/lib/fake/family/orders";
import { fake } from "@/lib/fake/route";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session, body) => change(session, id, body));
}
