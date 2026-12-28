import { fake } from "@/lib/fake/route";
import { detail } from "@/lib/fake/family/documents";

export async function GET(request: Request, { params }: { params: Promise<{ id: string; typeId: string }> }) {
  const { id, typeId } = await params;
  return fake(request, (session) => detail(session, id, typeId));
}
