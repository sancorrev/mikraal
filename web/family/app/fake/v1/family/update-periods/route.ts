import { fake } from "@/lib/fake/route";
import { updatePeriods } from "@/lib/fake/family/update-periods";

export const GET = (request: Request) => fake(request, updatePeriods);
