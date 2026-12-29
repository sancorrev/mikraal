import { fake } from "@/lib/fake/route";
import { dataChanges, sendDataChange } from "@/lib/fake/family/data-changes";

export async function GET(request: Request) {
  return fake(request, (session) => dataChanges(session));
}

export async function POST(request: Request) {
  return fake(request, (session, body) => sendDataChange(session, body));
}
