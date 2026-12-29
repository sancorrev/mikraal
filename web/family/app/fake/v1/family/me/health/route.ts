import { fake } from "@/lib/fake/route";
import { health } from "@/lib/fake/family/health";

export async function GET(request: Request) {
  return fake(request, (session) => health(session));
}
