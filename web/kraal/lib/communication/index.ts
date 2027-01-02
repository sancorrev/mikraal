import { api, openLink } from "../api";
import { apiBoard, apiNotices } from "./api-source";
import type { Board, Notices } from "./types";

export const board: Board = apiBoard(api, openLink);
export const notices: Notices = apiNotices(api);
