import { Suspense } from "react";
import { Arrival } from "./Arrival";

export default function Page() {
  return (
    <Suspense>
      <Arrival />
    </Suspense>
  );
}
