import { activity } from "@/lib/fake/family/activities";
import { fake } from "@/lib/fake/route";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session) => activity(session, id));
}
