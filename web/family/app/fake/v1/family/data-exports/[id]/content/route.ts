import * as privacy from "@/lib/fake/family/privacy";
import { fake } from "@/lib/fake/route";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session) => privacy.download(session, id));
}
