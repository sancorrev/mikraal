import * as privacy from "@/lib/fake/family/privacy";
import { fake } from "@/lib/fake/route";

export const GET = (request: Request) => fake(request, privacy.deletionPreview);
export const POST = (request: Request) => fake(request, privacy.deleteMyAccount, { endSession: true });
