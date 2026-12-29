import { confirm } from "@/lib/fake/family/board";
import { fake } from "@/lib/fake/route";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session, { version }) => confirm(session, id, version));
}
