import { body, type KraalApi } from "../api/client";
import type { RosterDesk } from "./types";

export function apiRoster(api: KraalApi): RosterDesk {
  return {
    // Whole, and searched here: a name in the address would stay in the records of every machine on the way.
    members: async (signal) => (await body(api.GET("/v1/kraal/members", { signal }))).members,
    member: (id, signal) => body(api.GET("/v1/kraal/members/{id}", { params: { path: { id } }, signal })),
    documents: (id, signal) => body(api.GET("/v1/kraal/members/{id}/documents", { params: { path: { id } }, signal })),
    signatureCopy: async (id) => (await body(api.GET("/v1/kraal/signatures/{id}/copy", { params: { path: { id } }, parseAs: "blob" }))) as unknown as Blob,
    requestOptions: async (memberIds, signal) =>
      (await body(api.POST("/v1/kraal/document-requests/options", { body: { memberIds: [...memberIds] }, signal }))).options,
    askFor: async (request) => (await body(api.POST("/v1/kraal/document-requests", { body: request }))).memberIds,
  };
}
