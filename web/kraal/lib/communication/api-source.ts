import { body, type KraalApi } from "../api/client";
import { putFile } from "../files/put-file";
import { uuidv7 } from "../uuid";
import { mimeTypeOf } from "./files";
import type { Board, Notices } from "./types";

const of = (id: string) => ({ path: { id } });

export function apiBoard(api: KraalApi, openLink: (link: string) => Promise<Blob>): Board {
  return {
    list: (query, signal) => body(api.GET("/v1/kraal/announcements", { params: { query }, signal })),
    one: (id, signal) => body(api.GET("/v1/kraal/announcements/{id}", { params: of(id), signal })),
    create: (announcement) => body(api.POST("/v1/kraal/announcements", { body: announcement })),
    edit: (id, announcement) => body(api.PUT("/v1/kraal/announcements/{id}", { params: of(id), body: announcement })),
    publish: (id, version, publishAt) => body(api.POST("/v1/kraal/announcements/{id}/publish", { params: of(id), body: { version, publishAt } })),
    withdraw: (id) => body(api.POST("/v1/kraal/announcements/{id}/withdraw", { params: of(id) })),
    async upload(file) {
      const about = { id: uuidv7(), name: file.name, mimeType: mimeTypeOf(file), size: file.size };
      await putFile(await body(api.POST("/v1/kraal/announcement-files", { body: about })), file);
      return about;
    },
    async open(id, fileId) {
      const { url } = await body(api.GET("/v1/kraal/announcements/{id}/attachments/{fileId}/link", { params: { path: { id, fileId } } }));
      return openLink(url);
    },
  };
}

export function apiNotices(api: KraalApi): Notices {
  return {
    list: (before, signal) => body(api.GET("/v1/kraal/notices", { params: { query: { before } }, signal })),
    one: (id, signal) => body(api.GET("/v1/kraal/notices/{id}", { params: of(id), signal })),
    audiences: async (signal) => (await body(api.GET("/v1/kraal/notice-audiences", { signal }))).sections,
    send: (notice) => body(api.POST("/v1/kraal/notices", { body: notice })),
  };
}
