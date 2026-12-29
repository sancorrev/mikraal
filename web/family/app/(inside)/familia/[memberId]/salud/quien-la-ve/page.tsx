import { WhoSeesScreen } from "./WhoSees";

export default async function Page({ params }: { params: Promise<{ memberId: string }> }) {
  return <WhoSeesScreen place={(await params).memberId} />;
}
