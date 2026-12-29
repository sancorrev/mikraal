import { Summary } from "./Summary";

export default async function Page({ params }: { params: Promise<{ periodId: string }> }) {
  const { periodId } = await params;
  return <Summary periodId={periodId} />;
}
