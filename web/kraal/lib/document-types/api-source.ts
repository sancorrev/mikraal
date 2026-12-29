import { body, type KraalApi } from "../api/client";
import { ApiError } from "../api/errors";
import type { DocumentTypeDesk } from "./types";

export function apiDocumentTypes(api: KraalApi): DocumentTypeDesk {
  const of = (id: string) => ({ path: { id } });
  const list: DocumentTypeDesk["list"] = async (signal) =>
    (await body(api.GET("/v1/kraal/document-types", { params: { query: { archived: true } }, signal }))).types;
  return {
    list,
    one: async (id, signal) => {
      const found = (await list(signal)).find((type) => type.id === id);
      if (!found) throw new ApiError("not-found", 404);
      return found;
    },
    create: (type) => body(api.POST("/v1/kraal/document-types", { body: type })),
    change: (id, change) => body(api.PATCH("/v1/kraal/document-types/{id}", { params: of(id), body: change })),
    versions: async (id, signal) => (await body(api.GET("/v1/kraal/document-types/{id}/versions", { params: of(id), signal }))).versions,
    publish: (id, version) => body(api.POST("/v1/kraal/document-types/{id}/versions", { params: of(id), body: version })),
  };
}
