import { fake } from "@/lib/fake/route";
import { startUpload } from "@/lib/fake/family/documents";

export async function POST(request: Request) {
  return fake(request, (session, body) => startUpload(session, body, new URL(request.url).origin));
}
