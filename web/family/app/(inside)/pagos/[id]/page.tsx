import { Payment } from "./Payment";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Payment id={(await params).id} />;
}
