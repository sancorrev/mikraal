import { body, type KraalApi } from "../api/client";
import type { DocumentDesk, OpenFile } from "./types";

export function apiDocuments(api: KraalApi): DocumentDesk {
  const of = (id: string) => ({ path: { id } });
  return {
    inbox: async (signal) => (await body(api.GET("/v1/kraal/change-requests", { signal }))).changeRequests,
    one: (id, signal) => body(api.GET("/v1/kraal/change-requests/{id}", { params: of(id), signal })),
    approve: (id) => body(api.POST("/v1/kraal/change-requests/{id}/approve", { params: of(id) })),
    adjust: (id, adjustment) => body(api.POST("/v1/kraal/change-requests/{id}/adjust", { params: of(id), body: adjustment })),
    reject: (id, familyMessage) => body(api.POST("/v1/kraal/change-requests/{id}/reject", { params: of(id), body: { familyMessage } })),
  };
}

/** The link is used at once and forgotten: it never reaches the page, its address nor any state. */
export const apiFileOpener =
  (api: KraalApi, openLink: (link: string) => Promise<Blob>): OpenFile =>
  async (fileId) =>
    openLink((await body(api.GET("/v1/kraal/files/{id}/link", { params: { path: { id: fileId } } }))).url);
