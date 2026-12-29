import { boardApi, noticesApi } from "./client";
import type { FamilyBoard, FamilyNotices } from "./types";

/** 33: the board and the notices of the sections, of everybody or of one person. If one of the two fails, the other is shown. */
export interface Everything {
  person?: string;
  board?: FamilyBoard;
  notices?: FamilyNotices;
}

export async function everything(person?: string): Promise<Everything> {
  const [board, notices] = await Promise.allSettled([boardApi.list({ memberId: person }), noticesApi.list({ memberId: person })]);
  if (board.status === "rejected" && notices.status === "rejected") throw board.reason;
  return { person, ...(board.status === "fulfilled" ? { board: board.value } : {}), ...(notices.status === "fulfilled" ? { notices: notices.value } : {}) };
}
