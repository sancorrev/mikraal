import type { Schemas } from "../api/client";

export type DocumentType = Schemas["DocumentType"];
export type NewDocumentType = Schemas["NewDocumentType"];
export type DocumentTypeChange = Schemas["DocumentTypeChange"];
export type TextVersion = Schemas["TextVersion"];
export type NewTextVersion = Schemas["NewTextVersion"];
export type TextWordings = Schemas["TextWordings"];
export type Reviewer = DocumentType["reviewer"];
export type Validity = DocumentType["validity"];

/** What the group asks the families for, and the texts they sign. The server decides who may change any of it. */
export interface DocumentTypeDesk {
  /** All of them, also the archived ones. */
  list(signal?: AbortSignal): Promise<DocumentType[]>;
  /** The contract has no operation for just one: it is looked for in the list. */
  one(id: string, signal?: AbortSignal): Promise<DocumentType>;
  create(type: NewDocumentType): Promise<DocumentType>;
  change(id: string, change: DocumentTypeChange): Promise<DocumentType>;
  /** The published texts, the newest first. */
  versions(id: string, signal?: AbortSignal): Promise<TextVersion[]>;
  publish(id: string, version: NewTextVersion): Promise<TextVersion>;
}
