import { commonApi } from "../common-api";
import { FAKE_DATA } from "../config";
import { familyApi, familyFile } from "../family-api";
import { fakeRequest } from "../fake/client";
import { request } from "../http";
import type { AccountDeletionPreview, DataExport, LegalDocument, LegalText, Privacy, PrivacyRights, RightsRequest } from "./types";

const COPIES = "/v1/family/data-exports";
const REQUESTS = "/v1/family/rights-requests";

/** What a family can do with its data, as in the contract. Deleting the account is in lib/access: it closes the session. */
export const privacyApi: PrivacyRights = {
  view: () => familyApi<Privacy>("GET", "/v1/family/privacy"),
  copies: async () => (await familyApi<{ exports: DataExport[] }>("GET", COPIES)).exports,
  askCopy: (copy) => familyApi<DataExport>("POST", COPIES, copy),
  download: (id) => familyFile(`${COPIES}/${encodeURIComponent(id)}/content`),
  requests: async () => (await familyApi<{ requests: RightsRequest[] }>("GET", REQUESTS)).requests,
  ask: (r) => familyApi<RightsRequest>("POST", REQUESTS, r),
  cancel: (id) => familyApi<RightsRequest>("POST", `${REQUESTS}/${encodeURIComponent(id)}/cancel`),
  whatDeletingMeans: () => commonApi<AccountDeletionPreview>("GET", "/v1/accounts/me/deletion"),
};

/** viewLegalText: anybody can read it, without a session. */
export const legalText = (document: LegalDocument, locale: string): Promise<LegalText> =>
  (FAKE_DATA ? fakeRequest : request)<LegalText>("GET", `/v1/legal-texts/${document}`, undefined, { "Accept-Language": locale });
