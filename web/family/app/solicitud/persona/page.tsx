import type { Viewport } from "next";
import { Suspense } from "react";
import { Person } from "./Person";

export const viewport: Viewport = { themeColor: "#6F51F6" };

export default function Page() {
  return (
    <Suspense>
      <Person />
    </Suspense>
  );
}
