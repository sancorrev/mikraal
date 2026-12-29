import { fake } from "@/lib/fake/route";
import { myDetail } from "@/lib/fake/family/documents";

export async function GET(request: Request, { params }: { params: Promise<{ typeId: string }> }) {
  const { typeId } = await params;
  return fake(request, (session) => myDetail(session, typeId));
}
