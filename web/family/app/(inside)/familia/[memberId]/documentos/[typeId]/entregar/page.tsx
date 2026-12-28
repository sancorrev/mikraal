import { DeliverDocument } from "./DeliverDocument";

export default async function Page({ params }: { params: Promise<{ memberId: string; typeId: string }> }) {
  return <DeliverDocument {...await params} />;
}
