import type { Schemas } from "../api/client";

export type RosterMember = Schemas["RosterMember"];
export type MemberRecord = Schemas["MemberRecord"];
export type RecordGuardian = Schemas["RecordGuardian"];
export type AppState = Schemas["AppState"];

export type MemberDocuments = Schemas["MemberDocuments"];
export type MemberDocument = Schemas["MemberDocument"];
export type Signature = Schemas["KraalSignature"];
export type DocumentRequest = Schemas["NewDocumentRequest"];
/** A document that can be asked of some people at once, and who of them needs it. */
export type RequestOption = Schemas["DocumentRequestOption"];

/** Who is in the group. The server gives only the sections this person sees. */
export interface RosterDesk {
  members(signal: AbortSignal): Promise<RosterMember[]>;
  member(id: string, signal: AbortSignal): Promise<MemberRecord>;
  /** How their documents are in this round, and who signed what. */
  documents(id: string, signal: AbortSignal): Promise<MemberDocuments>;
  /** The PDF of what a family signed. Only when it is asked for. */
  signatureCopy(signatureId: string): Promise<Blob>;
  /** What whoever is looking can ask of all of them. */
  requestOptions(memberIds: readonly string[], signal: AbortSignal): Promise<RequestOption[]>;
  /** Asks several families for a document: all of them or none. Gives who has been asked: whoever has it already is not. */
  askFor(request: DocumentRequest): Promise<string[]>;
}
