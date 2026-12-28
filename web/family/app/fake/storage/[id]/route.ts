import { cookies } from "next/headers";
import { FAKE_DATA } from "@/lib/config";
import { store } from "@/lib/fake/family/documents";
import { SESSION_COOKIE } from "@/lib/fake/route";
import { Problem } from "@/lib/fake/server";

/** The file store of the invented data. It only counts the bytes: it keeps none. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!FAKE_DATA) return new Response(null, { status: 404 });
  const { id } = await params;
  try {
    store((await cookies()).get(SESSION_COOKIE)?.value, id, (await request.arrayBuffer()).byteLength);
    return new Response(null, { status: 200 });
  } catch (e) {
    return new Response(null, { status: e instanceof Problem ? e.status : 500 });
  }
}
