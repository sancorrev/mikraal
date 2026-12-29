import { change, preferences } from "@/lib/fake/family/notifications";
import { fake } from "@/lib/fake/route";

export const GET = (request: Request) => fake(request, preferences);
export const PUT = (request: Request) => fake(request, change);
