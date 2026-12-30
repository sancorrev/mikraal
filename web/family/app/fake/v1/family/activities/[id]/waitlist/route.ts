import { joinWaitlist } from "@/lib/fake/family/activities";
import { fake } from "@/lib/fake/route";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session, body) => joinWaitlist(session, id, body));
}
