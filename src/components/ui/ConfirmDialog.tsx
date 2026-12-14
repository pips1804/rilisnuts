"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, X } from "lucide-react";

const noopSubscribe = () => () => {};

/** True only on the client, after hydration (portals need document.body). */
function useIsClient() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  details?: string;
  warning?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  details,
  warning,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = true,
  pending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, pending, onCancel]);

  // Prevent the page behind the dialog from scrolling while it is open.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const isClient = useIsClient();
  if (!isClient) return null;

  // Render into document.body so the overlay is always centered on the
  // viewport. Animated ancestors (e.g. `animate-fade-up` with a retained
  // transform) otherwise become the containing block for `position: fixed`,
  // pushing the dialog to the middle of a long page instead of the screen.
  return createPortal(
    <div
      className={`motion-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px] transition-all duration-200 ${
        open
          ? "pointer-events-auto visible opacity-100"
          : "pointer-events-none invisible opacity-0"
      }`}
      onClick={() => {
        if (!pending) onCancel();
      }}
      role="alertdialog"
      aria-modal="true"
      aria-hidden={!open}
      aria-labelledby="confirm-dialog-title"
    >
      <div
        className={`motion-overlay w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-2xl transition-all duration-200 ease-out ${
          open
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-2 scale-[0.97] opacity-0"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                destructive
                  ? "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400"
                  : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)]"
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="confirm-dialog-title"
                className="text-sm font-semibold tracking-tight text-[var(--fg)]"
              >
                {title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--fg-muted)]">
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="pressable rounded-md p-1 text-[var(--fg-subtle)] hover:text-[var(--fg)] disabled:opacity-40"
            aria-label="Close confirmation dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {details && (
          <div className="mt-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 font-mono text-xs text-[var(--fg)]">
            {details}
          </div>
        )}

        {warning && (
          <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
            {warning}
          </p>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="pressable rounded-lg border border-[var(--border)] bg-[var(--card)] px-3.5 py-2 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className={`pressable rounded-lg px-3.5 py-2 text-xs font-medium disabled:opacity-50 ${
              destructive
                ? "bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500"
                : "bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90"
            }`}
          >
            {pending ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
