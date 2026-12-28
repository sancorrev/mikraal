import { fakeRead } from "@/lib/fake/route";
import { summary } from "@/lib/fake/server";

export const GET = fakeRead(summary);
