import { SignUp } from "./SignUp";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <SignUp id={(await params).id} />;
}
