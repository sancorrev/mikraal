import { Proof } from "./Proof";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Proof id={(await params).id} />;
}
