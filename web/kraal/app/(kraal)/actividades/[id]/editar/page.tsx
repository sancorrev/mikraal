import { EditActivityPage } from "@/components/activities/EditActivityPage";

export default async function Page({ params }: PageProps<"/actividades/[id]/editar">) {
  const { id } = await params;
  return <EditActivityPage key={id} id={id} />;
}
