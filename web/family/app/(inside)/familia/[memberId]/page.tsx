import { Record } from "./Record";

export default async function Page({ params }: { params: Promise<{ memberId: string }> }) {
  return <Record memberId={(await params).memberId} />;
}
