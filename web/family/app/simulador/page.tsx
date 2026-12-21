import { notFound } from "next/navigation";
import { FAKE_DATA } from "@/lib/config";
import { Simulator } from "./Simulator";

/** Controls of the fake data. Only in builds with fake data; never in production. */
export default function Page() {
  if (!FAKE_DATA) notFound();
  return <Simulator />;
}
