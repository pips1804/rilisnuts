import React, { Suspense } from "react";
import { DashboardClient } from "@/components/dashboard/DashboardClient";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-20 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-44 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
      }
    >
      <DashboardClient />
    </Suspense>
  );
}
