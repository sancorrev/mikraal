import { api } from "../api";
import { apiRounds } from "./api-source";
import type { RoundDesk } from "./types";

export const rounds: RoundDesk = apiRounds(api);
