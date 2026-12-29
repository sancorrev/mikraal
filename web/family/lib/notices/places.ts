/** Where the notices are. Only opaque ids in the address, never a title nor a section. */
export const NOTICES = "/avisos";
export const noticePlace = (id: string) => `${NOTICES}/${encodeURIComponent(id)}`;
export const announcementPlace = (id: string) => `${NOTICES}/tablon/${encodeURIComponent(id)}`;
