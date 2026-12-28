import { fake } from "@/lib/fake/route";
import { contexts } from "@/lib/fake/family/people";

export async function GET(request: Request) {
  return fake(request, (session) => contexts(session));
}
