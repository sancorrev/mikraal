import { VersionPage } from "@/components/document-types/VersionPage";

export default async function Page({ params }: PageProps<"/documentos/[id]/versiones/[version]">) {
  const { id, version } = await params;
  return <VersionPage key={`${id} ${version}`} id={id} version={version} />;
}
