import { SentChangeScreen } from "./SentChange";

export default async function Page({ params }: { params: Promise<{ memberId: string }> }) {
  return <SentChangeScreen place={(await params).memberId} />;
}
