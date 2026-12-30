import { Cancel } from "./Cancel";

export default async function Page({ params }: { params: Promise<{ id: string; memberId: string }> }) {
  return <Cancel {...await params} />;
}
