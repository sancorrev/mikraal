import { api } from "../api";
import { apiRightsDesk } from "./api-source";
import type { RightsDesk } from "./types";

export const rightsDesk: RightsDesk = apiRightsDesk(api);
