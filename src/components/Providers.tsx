"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { ThemeProvider } from "next-themes";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { Check, AlertCircle, X } from "lucide-react";
import type { SessionUser } from "@/lib/auth";

interface ToastItem {
  id: string;
  message: string;
  variant: "success" | "error" | "info";
  exiting?: boolean;
}

interface ToastContextValue {
  toast: (message: string, variant?: "success" | "error" | "info") => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within Providers");
  }
  return ctx;
}

interface AuthContextValue {
  user: SessionUser | null;
  isLoading: boolean;
  setUser: (user: SessionUser | null) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within Providers");
  }
  return ctx;
}

function AuthStateProvider({
  children,
  queryClient,
}: {
  children: React.ReactNode;
  queryClient: QueryClient;
}) {
  const router = useRouter();

  const {
    data: user = null,
    isLoading,
    refetch,
  } = useQuery<SessionUser | null>({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as { user: SessionUser | null };
      return data.user ?? null;
    },
    retry: false,
    staleTime: 60_000,
  });

  const setUser = useCallback(
    (nextUser: SessionUser | null) => {
      queryClient.setQueryData(["auth-me"], nextUser);
    },
    [queryClient]
  );

  const refreshUser = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      queryClient.clear();
      queryClient.setQueryData(["auth-me"], null);
      router.push("/login");
      router.refresh();
    }
  }, [queryClient, router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        setUser,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, exiting: true } : t))
    );
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 180);
  }, []);

  const toast = useCallback(
    (message: string, variant: "success" | "error" | "info" = "success") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, variant }]);
      setTimeout(() => {
        dismiss(id);
      }, 3200);
    },
    [dismiss]
  );

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <QueryClientProvider client={queryClient}>
        <AuthStateProvider queryClient={queryClient}>
          <ToastContext.Provider value={{ toast }}>
            {children}
            {/* Minimal monochrome toast stack */}
            <div
              aria-live="polite"
              className="pointer-events-none fixed top-4 left-1/2 z-50 flex -translate-x-1/2 flex-col gap-2 md:top-auto md:right-5 md:bottom-5 md:left-auto md:translate-x-0"
            >
              {toasts.map((item) => (
                <div
                  key={item.id}
                  className={`pointer-events-auto flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-sm ${
                    item.exiting ? "animate-toast-out" : "animate-toast-in"
                  } ${
                    item.variant === "error"
                      ? "border-red-500/40 bg-red-950 text-red-100 dark:bg-red-950 dark:text-red-100"
                      : "border-[var(--border-strong)] bg-[var(--accent)] text-[var(--accent-fg)]"
                  }`}
                >
                  {item.variant === "error" ? (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Check className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="max-w-xs truncate">{item.message}</span>
                  <button
                    type="button"
                    onClick={() => dismiss(item.id)}
                    className="ml-1 opacity-70 hover:opacity-100"
                    aria-label="Dismiss notification"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </ToastContext.Provider>
        </AuthStateProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
