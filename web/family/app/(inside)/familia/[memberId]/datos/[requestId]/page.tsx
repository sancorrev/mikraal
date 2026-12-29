import { DataRequest } from "./DataRequest";

export default async function Page({ params }: { params: Promise<{ memberId: string; requestId: string }> }) {
  const { memberId, requestId } = await params;
  return <DataRequest place={memberId} requestId={requestId} />;
}
