import { familyApi } from "../family-api";
import { ME } from "../me/types";
import type { ChangeRequest, Deliveries, DocumentOverview, Documents, FamilyDocumentDetail, FileUpload } from "./types";

/** A child's, or the account's own. */
const documentsOf = (whose: string) => (whose === ME ? "/v1/family/me/documents" : `/v1/family/children/${encodeURIComponent(whose)}/documents`);

/** listChildDocuments, viewChildDocument, listMyDocuments, viewMyDocument and familyFileLink, as in the contract. */
export const documentsApi: Documents = {
  of: (whose) => familyApi<DocumentOverview>("GET", documentsOf(whose)),
  detail: (whose, typeId) => familyApi<FamilyDocumentDetail>("GET", `${documentsOf(whose)}/${encodeURIComponent(typeId)}`),
  link: (fileId) => familyApi<{ url: string; expiresAt: string }>("GET", `/v1/family/files/${encodeURIComponent(fileId)}/link`),
};

/** startFileUpload, submitChangeRequest and withdrawChangeRequest, as in the contract. */
export const deliveriesApi: Deliveries = {
  startUpload: (file) => familyApi<FileUpload>("POST", "/v1/family/files", file),
  submit: (request) => familyApi<ChangeRequest>("POST", "/v1/family/change-requests", request),
  withdraw: (requestId) => familyApi<ChangeRequest>("POST", `/v1/family/change-requests/${encodeURIComponent(requestId)}/withdraw`),
};
