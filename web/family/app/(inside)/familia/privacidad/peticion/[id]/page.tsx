import { Request } from "./Request";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Request id={(await params).id} />;
}
