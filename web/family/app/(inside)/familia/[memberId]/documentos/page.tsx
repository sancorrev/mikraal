import { DocumentList } from "./DocumentList";

export default async function Page({ params }: { params: Promise<{ memberId: string }> }) {
  return <DocumentList memberId={(await params).memberId} />;
}
