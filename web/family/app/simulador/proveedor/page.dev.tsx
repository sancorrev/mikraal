import { FakeProvider } from "./FakeProvider";

/** In the place of the provider's pages. Only in builds with fake data (`.dev`, see next.config.ts). */
export default async function Page({ searchParams }: { searchParams: Promise<{ intento?: string }> }) {
  return <FakeProvider signUp={(await searchParams).intento === "crear"} />;
}
