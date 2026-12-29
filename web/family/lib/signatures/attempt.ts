import { uuidv7 } from "../uuid";
import type { Answer, NewSignature, SignableText } from "./types";

/** What the person has chosen for one member: an answer, or that they sign as read. */
export type Choice = Answer | "read";

/**
 * The signatures to send, with an id each that only changes if what is signed changes: pressing again after a lost
 * answer sends the same ids, and the server keeps one signature.
 */
export class SignatureIds {
  private readonly ids = new Map<string, string>();

  items(texts: readonly Pick<SignableText, "member" | "versionId" | "sha256">[], choices: Readonly<Record<string, Choice>>): NewSignature[] {
    return texts.flatMap((text) => {
      const memberId = text.member.personId;
      const choice = choices[memberId];
      if (!choice) return [];
      const key = [memberId, choice, text.versionId, text.sha256].join("/");
      const id = this.ids.get(key) ?? uuidv7();
      this.ids.set(key, id);
      return [{ id, memberId, ...(choice === "read" ? {} : { answer: choice }) }];
    });
  }

  /** Once signed, answering the same again later is another signature. */
  clear() {
    this.ids.clear();
  }
}
