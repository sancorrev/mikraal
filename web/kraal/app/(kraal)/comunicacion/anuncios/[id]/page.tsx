import { AnnouncementPage } from "@/components/communication/AnnouncementPage";

export default async function Page({ params }: PageProps<"/comunicacion/anuncios/[id]">) {
  const { id } = await params;
  return <AnnouncementPage key={id} id={id} />;
}
