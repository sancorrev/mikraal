"use client";
import { useParams } from "next/navigation";
import { AnnouncementPage, BoardPage, NewAnnouncementPage, NewNoticePage, NoticePage, NoticesPage } from "@/components/comms-proposal/Comms";

export default function Page() {
  switch ((useParams<{ path?: string[] }>().path ?? []).join("/")) {
    case "anuncio": return <AnnouncementPage />;
    case "anuncio/retirar": return <AnnouncementPage isWithdrawing />;
    case "anuncio/borrador": return <AnnouncementPage state="draft" />;
    case "anuncio/nuevo": return <NewAnnouncementPage />;
    case "anuncio/publicar": return <NewAnnouncementPage isPublishing />;
    case "anuncio/programar": return <NewAnnouncementPage isPublishing isLater />;
    case "avisos": return <NoticesPage />;
    case "aviso": return <NoticePage />;
    case "aviso/nuevo": return <NewNoticePage />;
    case "aviso/enviar": return <NewNoticePage isSending />;
    default: return <BoardPage />;
  }
}
