import { fake } from "@/lib/fake/route";
import { list, saveDraft } from "@/lib/fake/enrollments";

export async function GET(request: Request) {
  return fake(request, (session) => list(session));
}

export async function POST(request: Request) {
  return fake(request, (session, body) => saveDraft(session, body));
}
