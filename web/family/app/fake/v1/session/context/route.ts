import { fake } from "@/lib/fake/route";
import { activate } from "@/lib/fake/family/people";

export async function PUT(request: Request) {
  return fake(request, (session, body) => activate(session, body));
}
