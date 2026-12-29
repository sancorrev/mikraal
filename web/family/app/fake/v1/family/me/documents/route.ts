import { fake } from "@/lib/fake/route";
import { myOverview } from "@/lib/fake/family/documents";

export async function GET(request: Request) {
  return fake(request, (session) => myOverview(session));
}
