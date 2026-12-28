import { Suspense } from "react";
import { Start } from "./Start";

export default function Page() {
  return (
    <Suspense>
      <Start />
    </Suspense>
  );
}
