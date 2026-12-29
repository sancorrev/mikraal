import { fake } from "@/lib/fake/route";
import { changeAccount } from "@/lib/fake/server";

export async function PATCH(request: Request) {
  return fake(request, (session, body) => changeAccount(session, body));
}
