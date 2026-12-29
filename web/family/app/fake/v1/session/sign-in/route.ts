import { fake } from "@/lib/fake/route";
import * as server from "@/lib/fake/server";

export const POST = (request: Request) => fake(request, (id, body) => server.leave(server.session(id!), body));
