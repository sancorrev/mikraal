import * as privacy from "@/lib/fake/family/privacy";
import { fake } from "@/lib/fake/route";

export const GET = (request: Request) => fake(request, privacy.exports);
export const POST = (request: Request) => fake(request, privacy.askExport);
