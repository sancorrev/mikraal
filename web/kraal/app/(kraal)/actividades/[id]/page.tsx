import { ActivityPage } from "@/components/activities/ActivityPage";

export default async function Page({ params }: PageProps<"/actividades/[id]">) {
  const { id } = await params;
  return <ActivityPage key={id} id={id} />;
}
