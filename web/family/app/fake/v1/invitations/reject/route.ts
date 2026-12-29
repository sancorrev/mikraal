import { fake } from "@/lib/fake/route";
import { reject } from "@/lib/fake/family/invitations";

export async function POST(request: Request) {
  return fake(request, (session, body) => reject(session, body));
}
