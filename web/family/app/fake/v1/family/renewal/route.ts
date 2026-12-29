import { fake } from "@/lib/fake/route";
import { renewal } from "@/lib/fake/family/renewal";

export const GET = (request: Request) => fake(request, renewal);
