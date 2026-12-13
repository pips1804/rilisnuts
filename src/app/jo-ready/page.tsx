import React, { Suspense } from "react";
import { JOReadyClient } from "@/components/jo/JOReadyClient";

export default function JOReadyPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-20 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
      }
    >
      <JOReadyClient />
    </Suspense>
  );
}
