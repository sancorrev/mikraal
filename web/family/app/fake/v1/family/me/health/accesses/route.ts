import { fake } from "@/lib/fake/route";
import { healthAccesses } from "@/lib/fake/family/health";

export async function GET(request: Request) {
  return fake(request, (session) => healthAccesses(session));
}
