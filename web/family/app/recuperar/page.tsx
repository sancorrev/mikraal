import { redirect } from "next/navigation";
import { Provisional } from "@/components/Provisional";
import { FAKE_DATA } from "@/lib/config";

export default function Page() {
  // With real data the password is recovered at the provider's pages.
  if (!FAKE_DATA) redirect("/entrar");
  return <Provisional message="provisional.recover" back="/entrar" />;
}
