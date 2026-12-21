import { Suspense } from "react";
import { Birth } from "./Birth";

export default function Page() {
  return (
    <Suspense>
      <Birth />
    </Suspense>
  );
}
