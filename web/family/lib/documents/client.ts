import { familyApi } from "../family-api";
import type { ChangeRequest, Deliveries, DocumentOverview, Documents, FamilyDocumentDetail, FileUpload } from "./types";

const child = (id: string) => `/v1/family/children/${encodeURIComponent(id)}/documents`;

/** listChildDocuments, viewChildDocument and familyFileLink, as in the contract. */
export const documentsApi: Documents = {
  ofChild: (memberId) => familyApi<DocumentOverview>("GET", child(memberId)),
  detail: (memberId, typeId) => familyApi<FamilyDocumentDetail>("GET", `${child(memberId)}/${encodeURIComponent(typeId)}`),
  link: (fileId) => familyApi<{ url: string; expiresAt: string }>("GET", `/v1/family/files/${encodeURIComponent(fileId)}/link`),
};

/** startFileUpload, submitChangeRequest and withdrawChangeRequest, as in the contract. */
export const deliveriesApi: Deliveries = {
  startUpload: (file) => familyApi<FileUpload>("POST", "/v1/family/files", file),
  submit: (request) => familyApi<ChangeRequest>("POST", "/v1/family/change-requests", request),
  withdraw: (requestId) => familyApi<ChangeRequest>("POST", `/v1/family/change-requests/${encodeURIComponent(requestId)}/withdraw`),
};
