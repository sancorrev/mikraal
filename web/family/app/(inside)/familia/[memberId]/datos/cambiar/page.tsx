import { ChangeData } from "./ChangeData";

export default async function Page({ params }: { params: Promise<{ memberId: string }> }) {
  const { memberId } = await params;
  return <ChangeData place={memberId} />;
}
