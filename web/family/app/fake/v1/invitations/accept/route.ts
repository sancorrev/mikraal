import { fake } from "@/lib/fake/route";
import { accept } from "@/lib/fake/family/invitations";

export async function POST(request: Request) {
  return fake(request, (session, body) => accept(session, body));
}
