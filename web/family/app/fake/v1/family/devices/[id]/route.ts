import { register, remove } from "@/lib/fake/family/notifications";
import { fake } from "@/lib/fake/route";

type Context = { params: Promise<{ id: string }> };
export const PUT = (request: Request, { params }: Context) => fake(request, async (session, body) => register(session, (await params).id, body));
export const DELETE = (request: Request, { params }: Context) => fake(request, async (session) => remove(session, (await params).id));
