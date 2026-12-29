import { fake } from "@/lib/fake/route";
import { myRecord } from "@/lib/fake/family/people";

export async function GET(request: Request) {
  return fake(request, (session) => myRecord(session));
}
