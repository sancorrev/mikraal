import { Suspense } from "react";
import { Guardians } from "./Guardians";

export default function Page() {
  return (
    <Suspense>
      <Guardians />
    </Suspense>
  );
}
