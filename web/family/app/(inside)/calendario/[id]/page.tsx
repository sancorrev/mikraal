import { ActivityDetail } from "./ActivityDetail";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ActivityDetail id={(await params).id} />;
}
