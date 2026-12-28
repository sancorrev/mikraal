import { fake } from "@/lib/fake/route";
import { withdraw } from "@/lib/fake/family/documents";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session) => withdraw(session, id));
}
