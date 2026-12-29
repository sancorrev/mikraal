import type { Viewport } from "next";
import { Suspense } from "react";
import { ProviderEntry } from "@/components/ProviderEntry";

// The top is purple up to the very edge.
export const viewport: Viewport = { themeColor: "#6F51F6" };

export default function Page() {
  return (
    <Suspense>
      <ProviderEntry />
    </Suspense>
  );
}
