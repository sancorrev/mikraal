import { familyApi, familyFile } from "../family-api";
import type { FamilySignature, ShownText, SignableText, Signatures } from "./types";

/** getDocumentText, signDocument and downloadSignatureCopy, as in the contract. */
export const signaturesApi: Signatures = {
  text: (typeId, memberId, language) =>
    familyApi<SignableText>("GET", `/v1/family/documents/${encodeURIComponent(typeId)}/text?${new URLSearchParams({ memberId })}`, undefined, {
      "Accept-Language": language,
    }),
  sign: ({ versionId, language, wording, sha256 }: ShownText, items) =>
    familyApi<{ signatures: FamilySignature[] }>("POST", "/v1/family/signatures", { versionId, language, wording, sha256, items }).then(
      (r) => r.signatures,
    ),
  copy: (signatureId) => familyFile(`/v1/family/signatures/${encodeURIComponent(signatureId)}/copy`),
};
