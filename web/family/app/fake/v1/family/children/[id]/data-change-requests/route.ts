import { fake } from "@/lib/fake/route";
import { dataChanges, sendDataChange } from "@/lib/fake/family/data-changes";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session) => dataChanges(session, id));
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session, body) => sendDataChange(session, body, id));
}
