import { fake } from "@/lib/fake/route";
import { record } from "@/lib/fake/family/people";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session) => record(session, id));
}
