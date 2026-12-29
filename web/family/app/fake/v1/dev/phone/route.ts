import { phoneDoes } from "@/lib/fake/family/notifications";
import { fake } from "@/lib/fake/route";

/** Not in the contract: what the invented phone lets do (34). */
export const POST = (request: Request) => fake(request, (session, { does }) => phoneDoes(session, does));
