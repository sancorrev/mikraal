import { HealthStep } from "./HealthStep";

export default async function Page({ params }: { params: Promise<{ memberId: string }> }) {
  return <HealthStep place={(await params).memberId} />;
}
