import { fakeRead } from "@/lib/fake/route";
import { account } from "@/lib/fake/server";

export const GET = fakeRead(account);
