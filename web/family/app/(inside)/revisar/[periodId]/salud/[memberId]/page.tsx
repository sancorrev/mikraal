import { HealthReview } from "./HealthReview";

export default async function Page({ params }: { params: Promise<{ periodId: string; memberId: string }> }) {
  const { periodId, memberId } = await params;
  return <HealthReview periodId={periodId} place={memberId} />;
}
