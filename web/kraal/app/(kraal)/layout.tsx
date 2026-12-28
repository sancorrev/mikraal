"use client";

import { KraalFrame } from "@/components/frame/KraalFrame";
import { ROUTES } from "@/lib/navigation/routes";
import { workspaceSource } from "@/lib/workspace";

export default function KraalLayout({ children }: { children: React.ReactNode }) {
  return (
    <KraalFrame source={workspaceSource} routes={ROUTES}>
      {children}
    </KraalFrame>
  );
}
