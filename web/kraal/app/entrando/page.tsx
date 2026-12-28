import { Arrival } from "./Arrival";

/** Where the provider sends people back to. Out of the frame: there may be no session yet. */
export default async function ArrivalPage({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  const { error } = await searchParams;
  return <Arrival problem={error === undefined ? undefined : error === "unavailable" ? "unavailable" : "sign-in-failed"} />;
}
