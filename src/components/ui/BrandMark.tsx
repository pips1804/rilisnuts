import React from "react";

/**
 * Minimalist geometric mark representing a folded release note with changelog lines and a deploy arrow.
 */
export function BrandMark({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M7 3.5h7l4.5 4.5V19a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5Z" />
      <path d="M14 3.5V8h4.5" />
      <path d="M8.5 11.75h6" />
      <path d="M8.5 15.5h3" />
      <path d="M13.25 17 16 14.25" />
      <path d="M13.75 14.25H16v2.25" />
    </svg>
  );
}
