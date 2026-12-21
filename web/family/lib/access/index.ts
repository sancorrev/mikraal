import { FAKE_DATA } from "../config";
import { fakeAccess } from "./fake";
import { unavailableAccess } from "./unavailable";
import type { Access } from "./types";

export type * from "./types";

/** The account adapter chosen by configuration. With real data the fake one is not in the bundle. */
export const access: Access = FAKE_DATA ? fakeAccess : unavailableAccess;
