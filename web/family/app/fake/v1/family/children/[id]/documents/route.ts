import { fake } from "@/lib/fake/route";
import { overview } from "@/lib/fake/family/documents";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session) => overview(session, id));
}
