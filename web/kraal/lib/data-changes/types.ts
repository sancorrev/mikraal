import type { Schemas } from "../api/client";

export type DataChange = Schemas["KraalDataChange"];
export type DataChangeSummary = Schemas["DataChangeSummary"];
export type DataField = Schemas["DataField"];
export type FieldDecision = Schemas["FieldDecision"];
export type MemberData = Schemas["MemberData"];
export type Address = Schemas["Address"];

/** What the kraal does with the changes of data the families ask for. The server decides who answers them. */
export interface DataChangeDesk {
  inbox(signal: AbortSignal): Promise<DataChangeSummary[]>;
  one(id: string, signal?: AbortSignal): Promise<DataChange>;
  /** One decision for each field of the request. */
  resolve(id: string, decisions: FieldDecision[]): Promise<DataChange>;
}
