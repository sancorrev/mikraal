import * as privacy from "@/lib/fake/family/privacy";
import { fake } from "@/lib/fake/route";

export const GET = (request: Request) => fake(request, privacy.requests);
export const POST = (request: Request) => fake(request, privacy.ask);
