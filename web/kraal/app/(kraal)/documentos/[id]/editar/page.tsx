import { EditTypePage } from "@/components/document-types/EditTypePage";

export default async function Page({ params }: PageProps<"/documentos/[id]/editar">) {
  const { id } = await params;
  return <EditTypePage key={id} id={id} />;
}
