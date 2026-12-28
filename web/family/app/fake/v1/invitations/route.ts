import { fake } from "@/lib/fake/route";
import { invitations } from "@/lib/fake/family/people";

export async function GET(request: Request) {
  return fake(request, (session) => invitations(session));
}
