import { form } from "@/lib/fake/family/orders";
import { fake } from "@/lib/fake/route";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session) => form(session, id));
}
