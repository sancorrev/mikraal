import { Withdraw } from "./Withdraw";

export default async function Page({ params }: { params: Promise<{ memberId: string; typeId: string }> }) {
  return <Withdraw {...await params} />;
}
