import { fake } from "@/lib/fake/route";
import { submit } from "@/lib/fake/enrollments";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session) => submit(session, id));
}
