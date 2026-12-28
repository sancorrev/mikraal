import type { Schemas } from "../api/client";

export type Review = Schemas["ChangeRequestReview"];
export type ReviewSummary = Schemas["ChangeRequestSummary"];
export type DocumentContent = Schemas["DocumentContent"];
export type DocumentFile = Schemas["DocumentFile"];
export type Adjustment = Schemas["ChangeRequestAdjustment"];

/** What the kraal does with the documents the families send. The server decides which ones each person sees. */
export interface DocumentDesk {
  inbox(signal: AbortSignal): Promise<ReviewSummary[]>;
  one(id: string, signal?: AbortSignal): Promise<Review>;
  approve(id: string): Promise<Review>;
  adjust(id: string, adjustment: Adjustment): Promise<Review>;
  reject(id: string, familyMessage: string): Promise<Review>;
}

/** Opens a file. Each time is recorded for medical ones, so it is only for when somebody asks for that file. */
export type OpenFile = (fileId: string) => Promise<Blob>;
