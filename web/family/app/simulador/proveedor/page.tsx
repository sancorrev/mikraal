import { notFound } from "next/navigation";
import { FAKE_DATA } from "@/lib/config";
import { FakeProvider } from "./FakeProvider";

/** In the place of the provider's pages. Only in builds with fake data; never in production. */
export default async function Page({ searchParams }: { searchParams: Promise<{ intento?: string }> }) {
  if (!FAKE_DATA) notFound();
  return <FakeProvider signUp={(await searchParams).intento === "crear"} />;
}
