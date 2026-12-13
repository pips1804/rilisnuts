import React, { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-xs text-[var(--fg-subtle)]">
          Loading...
        </div>
      }
    >
      <AuthForm mode="register" />
    </Suspense>
  );
}
