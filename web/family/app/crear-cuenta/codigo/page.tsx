import { redirect } from "next/navigation";
import { FAKE_DATA } from "@/lib/config";
import { Code } from "./Code";

export default function Page() {
  // With real data the email is verified at the provider's pages.
  if (!FAKE_DATA) redirect("/entrar");
  return <Code />;
}
