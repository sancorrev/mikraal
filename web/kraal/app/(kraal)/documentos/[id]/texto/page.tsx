import { WriteTextPage } from "@/components/document-types/WriteTextPage";

export default async function Page({ params }: PageProps<"/documentos/[id]/texto">) {
  const { id } = await params;
  return <WriteTextPage key={id} id={id} />;
}
