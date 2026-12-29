import { FillInScreen } from "./FillIn";

export default async function Page({ params }: { params: Promise<{ memberId: string }> }) {
  return <FillInScreen place={(await params).memberId} />;
}
