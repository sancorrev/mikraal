import { samplePdf } from "@/lib/fake/family/pdf";
import { copyOf } from "@/lib/fake/family/signatures";
import { fake } from "@/lib/fake/route";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fake(request, (session) => {
    copyOf(session, id);
    return samplePdf();
  });
}
