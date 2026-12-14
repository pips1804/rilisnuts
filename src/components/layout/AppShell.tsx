"use client";

import React, { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { useIsFetching, useQuery } from "@tanstack/react-query";
import {
  Search,
  Plus,
  CalendarCheck2,
  Settings,
  Sun,
  Moon,
  Menu,
  X,
  LayoutGrid,
  FileEdit,
  LogOut,
  BookOpen,
} from "lucide-react";
import { fetchClientsWithCounts, fetchReleaseNotes } from "@/lib/queries";
import { CommandSearch } from "@/components/search/CommandSearch";
import { useAuth } from "@/components/Providers";
import { BrandMark } from "@/components/ui/BrandMark";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

function SidebarContent({
  onNavigate,
  onRequestLogout,
}: {
  onNavigate?: () => void;
  onRequestLogout: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeClientId = pathname === "/" ? searchParams.get("client") : null;
  const activeStatus = pathname === "/" ? searchParams.get("status") : null;
  const { user, isLoading: authLoading } = useAuth();
  const userId = user?.id ?? "";

  const { data: clients = [], isLoading: loadingClients } = useQuery({
    queryKey: ["clients-with-counts", userId],
    queryFn: () => fetchClientsWithCounts(userId, false),
    enabled: Boolean(userId),
  });

  const { data: allNotes = [] } = useQuery({
    queryKey: ["release-notes", userId, "summary-counts"],
    queryFn: () => fetchReleaseNotes(userId, {}),
    enabled: Boolean(userId),
  });

  const draftCount = allNotes.filter((n) => n.status === "draft").length;
  const showClientSkeletons = authLoading || loadingClients;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center gap-2.5 border-b border-[var(--border)] px-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-fg)]">
          <BrandMark className="h-4 w-4" />
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-semibold tracking-tight text-[var(--fg)]">
            rilisnuts
          </span>
          <span className="font-mono text-[10px] text-[var(--fg-subtle)]">
            RELEASE NOTES // OPS
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="mb-5 space-y-1">
          <p className="micro-label mb-2 px-2">01 — Views</p>
          <Link
            href="/"
            onClick={onNavigate}
            className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
              pathname === "/" && !activeClientId && activeStatus !== "draft"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--fg-muted)] hover:bg-[var(--border)]/40 hover:text-[var(--fg)]"
            }`}
          >
            <span className="flex items-center gap-2">
              <LayoutGrid className="h-3.5 w-3.5" />
              Dashboard
            </span>
            <span className="font-mono text-[11px] opacity-80">{clients.length}</span>
          </Link>

          <Link
            href="/?status=draft"
            onClick={onNavigate}
            className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
              pathname === "/" && activeStatus === "draft"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--fg-muted)] hover:bg-[var(--border)]/40 hover:text-[var(--fg)]"
            }`}
          >
            <span className="flex items-center gap-2">
              <FileEdit className="h-3.5 w-3.5" />
              Drafts
            </span>
            <span className="font-mono text-[11px] opacity-80">{draftCount}</span>
          </Link>

          <Link
            href="/jo-ready"
            onClick={onNavigate}
            className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
              pathname === "/jo-ready"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--fg-muted)] hover:bg-[var(--border)]/40 hover:text-[var(--fg)]"
            }`}
          >
            <span className="flex items-center gap-2">
              <CalendarCheck2 className="h-3.5 w-3.5" />
              JO Ready
            </span>
          </Link>

          <Link
            href="/admin"
            onClick={onNavigate}
            className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
              pathname === "/admin"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--fg-muted)] hover:bg-[var(--border)]/40 hover:text-[var(--fg)]"
            }`}
          >
            <span className="flex items-center gap-2">
              <Settings className="h-3.5 w-3.5" />
              Admin & Master Data
            </span>
          </Link>

          <Link
            href="/guide"
            onClick={onNavigate}
            className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
              pathname === "/guide"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--fg-muted)] hover:bg-[var(--border)]/40 hover:text-[var(--fg)]"
            }`}
          >
            <span className="flex items-center gap-2">
              <BookOpen className="h-3.5 w-3.5" />
              System Guide
            </span>
          </Link>
        </div>

        <div className="space-y-1">
          <div className="mb-2 flex items-center justify-between px-2">
            <p className="micro-label">02 — Clients</p>
            <span className="font-mono text-[10px] text-[var(--fg-subtle)]">
              {clients.length}
            </span>
          </div>
          {showClientSkeletons ? (
            <div className="space-y-1.5 px-1">
              {[1, 2, 3, 4].map((skeleton) => (
                <div
                  key={skeleton}
                  className="skeleton-shimmer h-8 rounded-lg border border-[var(--border)]/60"
                />
              ))}
            </div>
          ) : (
            clients.map((client) => {
              const isActive = activeClientId === client.id;
              return (
                <Link
                  key={client.id}
                  href={`/?client=${client.id}`}
                  onClick={onNavigate}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition-colors ${
                    isActive
                      ? "bg-[var(--accent)] font-medium text-[var(--accent-fg)]"
                      : "text-[var(--fg-muted)] hover:bg-[var(--border)]/40 hover:text-[var(--fg)]"
                  }`}
                >
                  <span className="truncate pr-2">{client.name}</span>
                  <span className="shrink-0 font-mono text-[11px] opacity-75">
                    {client.noteCount}
                  </span>
                </Link>
              );
            })
          )}
        </div>
      </div>

      <div className="space-y-2 border-t border-[var(--border)] p-3">
        <Link
          href="/notes/new"
          onClick={onNavigate}
          className="pressable flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          New Release Note
        </Link>

        {user && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[var(--fg)]">
                {user.displayName}
              </p>
              <p className="truncate font-mono text-[10px] text-[var(--fg-subtle)]">
                @{user.username}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onNavigate?.();
                onRequestLogout();
              }}
              className="pressable inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthRoute = pathname === "/login" || pathname === "/register";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const { resolvedTheme, setTheme } = useTheme();
  const { user, logout } = useAuth();
  const isFetchingCount = useIsFetching();

  useEffect(() => {
    if (isAuthRoute) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAuthRoute]);

  const toggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  if (isAuthRoute) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] md:block">
        <div className="sticky top-0 h-screen">
          <Suspense
            fallback={
              <div className="space-y-2 p-4">
                <div className="skeleton-shimmer h-8 rounded-lg" />
                <div className="skeleton-shimmer h-8 rounded-lg" />
                <div className="skeleton-shimmer h-8 rounded-lg" />
              </div>
            }
          >
            <SidebarContent onRequestLogout={() => setConfirmLogoutOpen(true)} />
          </Suspense>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      <div
        className={`motion-overlay fixed inset-0 z-40 flex transition-all duration-200 md:hidden ${
          mobileMenuOpen
            ? "pointer-events-auto visible opacity-100"
            : "pointer-events-none invisible opacity-0"
        }`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!mobileMenuOpen}
        aria-label="Client navigation drawer"
      >
        <div
          className={`motion-overlay fixed inset-0 bg-black/50 backdrop-blur-[1px] transition-opacity duration-200 ${
            mobileMenuOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={() => setMobileMenuOpen(false)}
        />
        <div
          className={`motion-overlay relative z-50 w-72 max-w-[82vw] border-r border-[var(--border)] bg-[var(--surface)] transition-transform duration-200 ease-out ${
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="pressable absolute top-3.5 right-3 rounded-md p-1 text-[var(--fg-subtle)] hover:text-[var(--fg)]"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
          <Suspense fallback={null}>
            <SidebarContent
              onNavigate={() => setMobileMenuOpen(false)}
              onRequestLogout={() => setConfirmLogoutOpen(true)}
            />
          </Suspense>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)]/85 px-3 backdrop-blur-md sm:gap-3 sm:px-4 md:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)] md:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="pressable flex h-9 min-w-0 flex-1 max-w-md items-center justify-between gap-2 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--fg-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--fg)] sm:px-3"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate sm:hidden">Search notes...</span>
                <span className="hidden truncate sm:inline">
                  Search cases, report IDs, root cause, fixes...
                </span>
              </span>
              <kbd className="hidden shrink-0 rounded border border-[var(--border)] bg-[var(--card)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--fg-subtle)] sm:inline-block">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link
              href="/jo-ready"
              className="pressable hidden shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)] hover:bg-[var(--surface)] sm:inline-flex"
            >
              <CalendarCheck2 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Convert to JO Ready</span>
              <span className="lg:hidden">JO Ready</span>
            </Link>

            <Link
              href="/notes/new"
              className="pressable hidden shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90 sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" />
              New Note
            </Link>

            <Link
              href="/guide"
              className="pressable hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)] sm:inline-flex"
              title="System Guide & Documentation"
              aria-label="System Guide & Documentation"
            >
              <BookOpen className="h-4 w-4" />
            </Link>

            <Link
              href="/admin"
              className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
              title="Admin & Master Data"
              aria-label="Admin & Master Data"
            >
              <Settings className="h-4 w-4" />
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
              title="Toggle Light / Dark Mode"
              aria-label="Toggle Light / Dark Mode"
            >
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {user && (
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(true)}
                className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)] lg:w-auto lg:px-2.5"
                title={`Signed in as @${user.username} — click to sign out`}
                aria-label="Sign out"
              >
                <span className="hidden font-mono text-[11px] lg:inline">
                  @{user.username}
                </span>
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Global background data fetch indicator */}
          <div
            aria-hidden={isFetchingCount === 0}
            className={`pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] overflow-hidden transition-opacity duration-200 ${
              isFetchingCount > 0 ? "opacity-100" : "opacity-0"
            }`}
          >
            <div className="animate-progress-bar h-full w-2/5 bg-[var(--accent)]" />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:py-6 md:px-8">
          <div key={pathname} className="animate-fade-up">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Sticky Bottom Action Bar */}
      <nav
        aria-label="Mobile quick actions"
        className="fixed right-0 bottom-0 left-0 z-30 grid grid-cols-3 gap-1.5 border-t border-[var(--border)] bg-[var(--bg)]/95 px-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="pressable flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] py-2 text-xs font-medium text-[var(--fg)]"
        >
          <Search className="h-3.5 w-3.5" />
          Search
        </button>
        <Link
          href="/jo-ready"
          className="pressable flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] py-2 text-xs font-medium text-[var(--fg)]"
        >
          <CalendarCheck2 className="h-3.5 w-3.5" />
          JO Ready
        </Link>
        <Link
          href="/notes/new"
          className="pressable flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] py-2 text-xs font-medium text-[var(--accent-fg)]"
        >
          <Plus className="h-3.5 w-3.5" />
          New Note
        </Link>
      </nav>

      <CommandSearch open={searchOpen} onClose={() => setSearchOpen(false)} />

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Sign out of rilisnuts?"
        description="You will need to sign in again with your username and password to access your release notes workspace."
        details={
          user ? `@${user.username} — ${user.displayName}` : undefined
        }
        confirmLabel="Sign Out"
        destructive={false}
        pending={loggingOut}
        onCancel={() => setConfirmLogoutOpen(false)}
        onConfirm={async () => {
          setLoggingOut(true);
          try {
            await logout();
          } finally {
            setLoggingOut(false);
            setConfirmLogoutOpen(false);
          }
        }}
      />
    </div>
  );
}
