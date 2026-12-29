import type { Schemas } from "../api/client";

export type RosterMember = Schemas["RosterMember"];
export type MemberRecord = Schemas["MemberRecord"];
export type RecordGuardian = Schemas["RecordGuardian"];
export type AppState = Schemas["AppState"];

/** Who is in the group. The server gives only the sections this person sees. */
export interface RosterDesk {
  members(signal: AbortSignal): Promise<RosterMember[]>;
  member(id: string, signal: AbortSignal): Promise<MemberRecord>;
}
