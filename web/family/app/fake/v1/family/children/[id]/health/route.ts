import { fake } from "@/lib/fake/route";
import { health } from "@/lib/fake/family/health";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session) => health(session, id));
}
