import { TypePage } from "@/components/document-types/TypePage";

export default async function Page({ params }: PageProps<"/documentos/[id]">) {
  const { id } = await params;
  return <TypePage key={id} id={id} />;
}
