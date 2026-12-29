import { fake } from "@/lib/fake/route";
import { sendHealth } from "@/lib/fake/family/health";

export async function POST(request: Request) {
  return fake(request, (session, body) => sendHealth(session, body));
}
