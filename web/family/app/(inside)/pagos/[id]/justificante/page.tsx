import { isForAll } from "@/lib/payments/places";
import { Proof } from "./Proof";

export default async function Page({ params, searchParams }: PageProps<"/pagos/[id]/justificante">) {
  return <Proof id={(await params).id} all={isForAll(await searchParams)} />;
}
