import { fake } from "@/lib/fake/route";
import { view } from "@/lib/fake/enrollments";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session) => view(session, id));
}
