import { EditAnnouncementPage } from "@/components/communication/EditAnnouncementPage";

export default async function Page({ params }: PageProps<"/comunicacion/anuncios/[id]/editar">) {
  const { id } = await params;
  return <EditAnnouncementPage key={id} id={id} />;
}
