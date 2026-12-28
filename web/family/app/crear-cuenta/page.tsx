import { redirect } from "next/navigation";
import { FAKE_DATA } from "@/lib/config";
import { SignUp } from "./SignUp";

export default function Page() {
  // With real data the account is created at the provider's pages.
  if (!FAKE_DATA) redirect("/entrar");
  return <SignUp />;
}
