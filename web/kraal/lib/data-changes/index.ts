import { api } from "../api";
import { apiDataChanges } from "./api-source";
import type { DataChangeDesk } from "./types";

export const dataChanges: DataChangeDesk = apiDataChanges(api);
