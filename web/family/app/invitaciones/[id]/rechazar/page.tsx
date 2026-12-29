import { Reject } from "./Reject";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Reject id={(await params).id} />;
}
