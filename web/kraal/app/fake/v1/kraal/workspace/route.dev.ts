import { fakeRead } from "@/lib/fake/route";
import { workspace } from "@/lib/fake/server";

export const GET = fakeRead(workspace);
