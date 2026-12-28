import { WhoseDocument } from "./WhoseDocument";

export default async function Page({ params }: { params: Promise<{ typeId: string; members: string[] }> }) {
  return <WhoseDocument {...await params} />;
}
