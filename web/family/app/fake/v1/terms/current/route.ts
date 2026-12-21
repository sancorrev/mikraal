import { fake } from "@/lib/fake/route";
import { TERMS } from "@/lib/fake/server";

export async function GET(request: Request) {
  return fake(request, () => TERMS);
}
