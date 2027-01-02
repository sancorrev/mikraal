import { ROUTES } from "../navigation/routes";

/** The board and, next to it, what the sections send. */
export const COMMUNICATION = ROUTES.communication;
export const NOTICES = `${COMMUNICATION}/avisos` as const;
export const NEW_NOTICE = `${NOTICES}/nuevo` as const;
export const noticeHref = (id: string) => `${NOTICES}/${id}`;
const ANNOUNCEMENTS = `${COMMUNICATION}/anuncios` as const;
export const NEW_ANNOUNCEMENT = `${ANNOUNCEMENTS}/nuevo` as const;
export const announcementHref = (id: string) => `${ANNOUNCEMENTS}/${id}`;
export const editAnnouncementHref = (id: string) => `${announcementHref(id)}/editar`;
