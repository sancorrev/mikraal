import { fakeRead } from "@/lib/fake/route";
import { contexts } from "@/lib/fake/server";

export const GET = fakeRead((_, scenario) => contexts(scenario));
