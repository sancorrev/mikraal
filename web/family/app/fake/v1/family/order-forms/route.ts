import { forms } from "@/lib/fake/family/orders";
import { fake } from "@/lib/fake/route";

export const GET = (request: Request) => fake(request, forms);
