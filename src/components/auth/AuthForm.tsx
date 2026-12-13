"use client";

import React, { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, KeyRound, LogIn, Moon, ShieldAlert, Sun, UserPlus } from "lucide-react";
import { useAuth, useToast } from "@/components/Providers";
import { BrandMark } from "@/components/ui/BrandMark";
import { sanitizeNextPath, type SessionUser } from "@/lib/auth";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"));
  const { setUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === "register";

  const { data: authConfig } = useQuery<{
    allowRegistration: boolean;
    requireInviteCode: boolean;
  }>({
    queryKey: ["auth-config"],
    queryFn: async () => {
      const res = await fetch("/api/auth/config", { cache: "no-store" });
      if (!res.ok) {
        return { allowRegistration: true, requireInviteCode: false };
      }
      return res.json();
    },
    enabled: isRegister,
    staleTime: 60_000,
  });

  const registrationClosed = isRegister && authConfig?.allowRegistration === false;
  const requireInviteCode = isRegister && Boolean(authConfig?.requireInviteCode);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim()) {
      setError("Username is required.");
      return;
    }
    if (!password) {
      setError("Password is required.");
      return;
    }
    if (isRegister && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (requireInviteCode && !inviteCode.trim()) {
      setError("Invite code is required.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isRegister ? "/api/auth/register" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          password,
          displayName: isRegister ? displayName : undefined,
          inviteCode: isRegister && requireInviteCode ? inviteCode : undefined,
        }),
      });

      const data = (await res.json()) as {
        user?: SessionUser;
        claimedExisting?: boolean;
        error?: string;
      };

      if (!res.ok || !data.user) {
        setError(data.error || "Authentication failed.");
        return;
      }

      queryClient.clear();
      setUser(data.user);

      if (isRegister) {
        toast(
          data.claimedExisting
            ? `Welcome @${data.user.username} — existing release notes assigned to your workspace`
            : `Account @${data.user.username} created`
        );
      } else {
        toast(`Signed in as @${data.user.username}`);
      }

      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="halftone-bg relative flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4 py-12 text-[var(--fg)]">
      <button
        type="button"
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        className="pressable fixed top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
        aria-label="Toggle Light / Dark Mode"
      >
        {mounted && resolvedTheme === "dark" ? (
          <Sun className="h-4 w-4" />
        ) : (
          <Moon className="h-4 w-4" />
        )}
      </button>

      <div className="animate-fade-up w-full max-w-sm space-y-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm sm:p-7">
        <div className="flex items-center gap-3 border-b border-[var(--border)] pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-fg)]">
            <BrandMark className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-subtle)]">
              RELEASE NOTES // OPS
            </p>
            <h1 className="text-base font-semibold tracking-tight">
              rilisnuts
            </h1>
          </div>
        </div>

        <div>
          <p className="micro-label">
            {isRegister ? "01 — Create Workspace" : "01 — Sign In"}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            {isRegister
              ? "Register with a username and password for your private release notes workspace."
              : "Enter your username and password to access your release notes."}
          </p>
        </div>

        {registrationClosed ? (
          <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fg-muted)]" />
              <div>
                <p className="font-medium text-[var(--fg)]">
                  Registration is closed
                </p>
                <p className="mt-1 text-[var(--fg-muted)]">
                  Public sign-ups have been disabled for this workspace. Sign in with an existing account instead.
                </p>
              </div>
            </div>
            <Link
              href="/login"
              className="pressable flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] text-xs font-medium text-[var(--accent-fg)]"
            >
              <LogIn className="h-3.5 w-3.5" />
              Go to Sign In
            </Link>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="auth-username"
              className="mb-1.5 block text-xs font-medium"
            >
              Username
            </label>
            <input
              id="auth-username"
              type="text"
              autoComplete="username"
              autoFocus
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. jp"
              className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--border-strong)] focus:outline-none"
            />
            {isRegister && (
              <p className="mt-1 text-[11px] text-[var(--fg-subtle)]">
                3–32 characters: letters, numbers, ., _, or -
              </p>
            )}
          </div>

          {isRegister && (
            <div>
              <label
                htmlFor="auth-display-name"
                className="mb-1.5 block text-xs font-medium"
              >
                Display Name / Dev Initials{" "}
                <span className="text-[var(--fg-subtle)]">(optional)</span>
              </label>
              <input
                id="auth-display-name"
                type="text"
                autoComplete="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. JP"
                className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-xs font-medium"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete={isRegister ? "new-password" : "current-password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pr-9 pl-3 text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--border-strong)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[var(--fg-subtle)] hover:text-[var(--fg)]"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            {isRegister && (
              <p className="mt-1 text-[11px] text-[var(--fg-subtle)]">
                Minimum 6 characters
              </p>
            )}
          </div>

          {isRegister && (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="mb-1.5 block text-xs font-medium"
              >
                Confirm Password
              </label>
              <input
                id="auth-confirm-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>
          )}

          {requireInviteCode && (
            <div>
              <label
                htmlFor="auth-invite-code"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium"
              >
                <KeyRound className="h-3 w-3 text-[var(--fg-subtle)]" />
                Invite Code
              </label>
              <input
                id="auth-invite-code"
                type="password"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Enter workspace invite code"
                className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div className="animate-fade-in rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="pressable flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] text-xs font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
          >
            {isRegister ? (
              <>
                <UserPlus className="h-3.5 w-3.5" />
                {submitting ? "Creating account..." : "Create Account"}
              </>
            ) : (
              <>
                <LogIn className="h-3.5 w-3.5" />
                {submitting ? "Signing in..." : "Sign In"}
              </>
            )}
          </button>
        </form>
        )}

        <div className="border-t border-[var(--border)] pt-4 text-center text-xs text-[var(--fg-muted)]">
          {isRegister ? (
            <>
              Already have an account?{" "}
              <Link
                href={
                  nextPath !== "/"
                    ? `/login?next=${encodeURIComponent(nextPath)}`
                    : "/login"
                }
                className="font-medium text-[var(--fg)] underline underline-offset-2"
              >
                Sign in
              </Link>
            </>
          ) : (
            <>
              Need an account?{" "}
              <Link
                href={
                  nextPath !== "/"
                    ? `/register?next=${encodeURIComponent(nextPath)}`
                    : "/register"
                }
                className="font-medium text-[var(--fg)] underline underline-offset-2"
              >
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
