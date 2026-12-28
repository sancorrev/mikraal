import { createHash } from "node:crypto";
import type { FamilySignature, SignableText } from "../../signatures/types";
import { Problem } from "../server";
import { childWith, myName, worldOf } from "./state";

const digest = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const ANSWERS = ["yes", "no"];

/** getDocumentText. Only Spanish, as the backend's samples. */
export function text(sessionId: string | undefined, typeId: string, memberId: string): SignableText {
  const w = worldOf(sessionId);
  const child = childWith(w, memberId);
  if (child.myRights.length === 0) throw new Problem(403, "missing-right");
  const type = w.types.find((t) => t.id === typeId);
  const current = w.texts[typeId];
  if (!type || !current) throw new Problem(404, "not-found");
  const signature = w.signatures.filter((s) => s.memberId === memberId && s.documentTypeId === typeId).at(-1);
  const canSign = child.myRights.includes("sign");
  return {
    documentTypeId: typeId,
    name: type.name,
    answerKind: type.answerKind ?? "acknowledge",
    ...current,
    language: "es-ES",
    wording: "guardian",
    sha256: digest(current.text),
    member: { personId: child.id, name: child.name, surnames: child.surnames },
    roundName: "2026–27",
    canSign,
    whoCanSign: [canSign ? myName(sessionId).full : "Carla Molina Ruiz"],
    ...(signature ? { signature } : {}),
  };
}

/** signDocument: all or nothing. */
export function sign(sessionId: string | undefined, body: Record<string, unknown>): { signatures: FamilySignature[] } {
  const w = worldOf(sessionId);
  const items = body.items as { id?: string; memberId?: string; answer?: string }[] | undefined;
  if (!Array.isArray(items) || items.length === 0 || items.length > 10) throw new Problem(400, "invalid-data");
  const found = Object.entries(w.texts).find(([, t]) => t.versionId === body.versionId);
  if (!found) throw new Problem(409, "text-version-outdated");
  const [typeId, current] = found;
  if (digest(current.text) !== body.sha256 || body.wording !== "guardian" || body.language !== "es-ES") throw new Problem(400, "text-mismatch");
  const consent = w.types.find((t) => t.id === typeId)?.answerKind === "yes-no";
  const signatures = items.map(({ id, memberId, answer }): FamilySignature => {
    if (!id || !memberId || consent !== ANSWERS.includes(answer ?? "")) throw new Problem(400, "invalid-data");
    childWith(w, memberId, "sign");
    return (
      w.signatures.find((s) => s.id === id) ?? {
        id, memberId, documentTypeId: typeId, textVersion: current.version, language: "es-ES", answer: (answer ?? "signed") as FamilySignature["answer"],
        capacity: "guardian", signedBy: myName(sessionId).full, signedByMe: true, signedAt: new Date().toISOString(), roundName: "2026–27",
      }
    );
  });
  for (const s of signatures) if (!w.signatures.some((x) => x.id === s.id)) w.signatures.push(s);
  return { signatures };
}

/** downloadSignatureCopy, only that it is one of the account's. */
export function copyOf(sessionId: string | undefined, id: string) {
  if (!worldOf(sessionId).signatures.some((s) => s.id === id)) throw new Problem(404, "not-found");
}

/** Not in the contract: the group publishes another version, to try what happens to whoever is reading. */
export function publishNewVersion(sessionId: string | undefined, typeId: string) {
  const current = worldOf(sessionId).texts[typeId];
  if (!current) throw new Problem(404, "not-found");
  current.version++;
  current.versionId = `${current.versionId.slice(0, -3)}9${String(current.version).padStart(2, "0")}`;
  current.text = current.text.replace("Esta autorización", "Texto nuevo de la versión de prueba.\n\nEsta autorización");
}
