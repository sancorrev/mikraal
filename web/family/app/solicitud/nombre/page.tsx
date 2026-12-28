import { Suspense } from "react";
import { Name } from "./Name";

export default function Page() {
  return (
    <Suspense>
      <Name />
    </Suspense>
  );
}
