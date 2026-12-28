import { DocumentDetail } from "./DocumentDetail";

export default async function Page({ params }: { params: Promise<{ memberId: string; typeId: string }> }) {
  return <DocumentDetail {...await params} />;
}
