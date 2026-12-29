import { AnnouncementDetail } from "./AnnouncementDetail";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <AnnouncementDetail id={(await params).id} />;
}
