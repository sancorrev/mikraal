import { LeaveOne } from "./LeaveOne";

export default async function Page({ params }: { params: Promise<{ place: string }> }) {
  return <LeaveOne place={(await params).place} />;
}
