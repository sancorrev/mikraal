import { attachmentLink } from "@/lib/fake/family/board";
import { fake } from "@/lib/fake/route";

export async function GET(request: Request, { params }: { params: Promise<{ id: string; fileId: string }> }) {
  const { id, fileId } = await params;
  return fake(request, (session) => attachmentLink(session, id, fileId, new URL(request.url).origin));
}
