import { fake } from "@/lib/fake/route";
import * as server from "@/lib/fake/server";

// The fake server of the account screens. Only in builds with fake data; see lib/fake/route.ts.
type Context = { params: Promise<{ operation: string }> };

export async function GET(request: Request, { params }: Context) {
  const { operation } = await params;
  if (operation !== "state") return new Response(null, { status: 404 });
  return fake(request, (id) => (id ? server.view(server.session(id)) : { stage: "anonymous" }));
}

export async function POST(request: Request, { params }: Context) {
  const { operation } = await params;
  const step = {
    "sign-up": server.signUp,
    verify: server.verify,
    resend: server.resend,
    "sign-in": server.signIn,
  }[operation];
  if (operation === "sign-out") return fake(request, (id) => void (id && server.endSession(id)), { endSession: true });
  if (!step) return new Response(null, { status: 404 });
  return fake(request, (id, body) => {
    const s = server.session(id!);
    step(s, body);
    return server.view(s);
  });
}

export async function PATCH(request: Request, { params }: Context) {
  const { operation } = await params;
  if (operation !== "me") return new Response(null, { status: 404 });
  let locale: string | undefined;
  return fake(
    request,
    (id, body) => {
      const s = server.session(id!);
      locale = server.saveDetails(s, body);
      return server.view(s);
    },
    { setLocale: () => locale },
  );
}
