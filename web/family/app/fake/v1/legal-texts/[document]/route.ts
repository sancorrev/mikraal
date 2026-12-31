import * as privacy from "@/lib/fake/family/privacy";
import { fake } from "@/lib/fake/route";

export async function GET(request: Request, { params }: { params: Promise<{ document: string }> }) {
  const { document } = await params;
  return fake(request, () => privacy.legal(document));
}
