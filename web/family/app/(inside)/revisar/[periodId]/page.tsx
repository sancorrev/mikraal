import { Review } from "./Review";

export default async function Page({ params }: { params: Promise<{ periodId: string }> }) {
  const { periodId } = await params;
  return <Review periodId={periodId} />;
}
