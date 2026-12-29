import { Simulator } from "./Simulator";

/** Controls of the fake data. Only in builds with fake data (`.dev`, see next.config.ts). */
export default function Page() {
  return <Simulator />;
}
