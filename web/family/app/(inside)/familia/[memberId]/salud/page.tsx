import { HealthRecordScreen } from "./HealthRecord";

export default async function Page({ params }: { params: Promise<{ memberId: string }> }) {
  return <HealthRecordScreen place={(await params).memberId} />;
}
