import { Resume } from "./Resume";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Resume id={(await params).id} />;
}
