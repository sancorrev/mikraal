/** As SignableText, FamilySignature and NewSignatures in contracts/generated/family.yaml (package 06). */
export type AnswerKind = "acknowledge" | "yes-no";
export type Answer = "yes" | "no";

export interface FamilySignature {
  id: string;
  memberId: string;
  documentTypeId: string;
  textVersion: number;
  language: string;
  answer: "signed" | Answer;
  capacity: "guardian" | "holder" | "on-behalf";
  /** Name of who signed. */
  signedBy: string;
  signedByMe: boolean;
  signedAt: string;
  roundName: string;
}

export interface SignableText {
  documentTypeId: string;
  name: string;
  answerKind: AnswerKind;
  versionId: string;
  version: number;
  /** Of the text served, which may be a fallback. */
  language: string;
  wording: "guardian" | "adult" | "on-behalf";
  text: string;
  /** Digest of `text`, sent back when signing. */
  sha256: string;
  member: { personId: string; name: string; surnames: string };
  roundName: string;
  canSign: boolean;
  whoCanSign: string[];
  /** The one that counts in this round, if any. */
  signature?: FamilySignature;
}

/** The text that was shown, exactly. */
export type ShownText = Pick<SignableText, "versionId" | "language" | "wording" | "sha256">;

export interface NewSignature {
  /** UUIDv7 made by the app: signing again with it never makes a second one. */
  id: string;
  memberId: string;
  /** Only and always for `yes-no`. */
  answer?: Answer;
}

/**
 * Errors are `ApiError`: offline, server, missing-right, not-found, text-version-outdated, text-mismatch,
 * answer-decided-by-holder.
 */
export interface Signatures {
  text(typeId: string, memberId: string, language: string): Promise<SignableText>;
  /** All or nothing, with one piece of evidence per member. */
  sign(shown: ShownText, items: NewSignature[]): Promise<FamilySignature[]>;
  /** The PDF copy, only in memory. */
  copy(signatureId: string): Promise<Blob>;
}
