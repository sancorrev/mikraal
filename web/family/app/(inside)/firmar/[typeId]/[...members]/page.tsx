import { Sign } from "./Sign";

export default async function Page({ params }: { params: Promise<{ typeId: string; members: string[] }> }) {
  return <Sign {...await params} />;
}
