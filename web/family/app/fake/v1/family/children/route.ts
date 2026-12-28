import { fake } from "@/lib/fake/route";
import { children } from "@/lib/fake/family/people";

export async function GET(request: Request) {
  return fake(request, (session) => children(session));
}
