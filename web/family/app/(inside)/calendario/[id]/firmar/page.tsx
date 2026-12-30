import { Answer } from "./Answer";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Answer id={(await params).id} />;
}
