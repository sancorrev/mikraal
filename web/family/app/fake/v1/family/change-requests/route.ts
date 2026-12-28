import { fake } from "@/lib/fake/route";
import { submit } from "@/lib/fake/family/documents";

export async function POST(request: Request) {
  return fake(request, (session, body) => submit(session, body));
}
