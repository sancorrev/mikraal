import { samplePdf } from "@/lib/fake/family/pdf";
import { fake } from "@/lib/fake/route";

/** What a file's link opens, with the headers of the backend. */
export async function GET(request: Request) {
  return fake(request, () => samplePdf({ "Content-Security-Policy": "sandbox; default-src 'none'" }));
}
