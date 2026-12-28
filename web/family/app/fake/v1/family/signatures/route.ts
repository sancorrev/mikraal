import { fake } from "@/lib/fake/route";
import { sign } from "@/lib/fake/family/signatures";

export async function POST(request: Request) {
  return fake(request, (session, body) => sign(session, body));
}
