"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCopy,
  FilePlus2,
  GripVertical,
  Info,
  LayoutGrid,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const SECTIONS = [
  { id: "overview", label: "01 Overview" },
  { id: "dashboard", label: "02 Dashboard" },
  { id: "editor", label: "03 Release Note Editor" },
  { id: "jo-ready", label: "04 JO Ready Converter" },
  { id: "search", label: "05 Global Search" },
  { id: "admin", label: "06 Admin & Backups" },
] as const;

export function GuideClient() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="micro-label">Workspace Documentation // Manual</p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <BookOpen className="h-5 w-5" />
            How rilisnuts Works
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--fg-muted)]">
            Complete reference for logging Acumatica release notes, formatting
            Viber / Markdown group chat messages, and generating Job Order
            timesheets without redundant typing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/notes/new"
            className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            New Release Note
          </Link>
          <Link
            href="/jo-ready"
            className="pressable inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3.5 py-2 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)]"
          >
            <CalendarCheck2 className="h-3.5 w-3.5" />
            Open JO Ready
          </Link>
        </div>
      </section>

      {/* Quick-jump Pills */}
      <nav
        aria-label="Documentation sections"
        className="flex flex-wrap items-center gap-1.5"
      >
        {SECTIONS.map((sec) => (
          <a
            key={sec.id}
            href={`#${sec.id}`}
            className="pressable rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-mono text-[11px] font-medium text-[var(--fg-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
          >
            {sec.label}
          </a>
        ))}
      </nav>

      {/* 01 — Overview & Daily Workflow */}
      <section
        id="overview"
        className="scroll-mt-20 space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
      >
        <div>
          <p className="micro-label">01 — Overview &amp; Daily Workflow</p>
          <h2 className="mt-1 text-base font-semibold tracking-tight">
            One Source of Truth: Log Once, Copy Everywhere
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--fg-muted)]">
            <span className="font-mono font-medium text-[var(--fg)]">
              rilisnuts
            </span>{" "}
            stores your client deployments, cases, and customization changelogs
            in one structured place so your Viber/WhatsApp updates and end-of-day
            Job Order (JO) entries are generated automatically from the same
            data.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold text-[var(--fg-subtle)]">
                STEP 01
              </span>
              <FilePlus2 className="h-4 w-4 text-[var(--fg-muted)]" />
            </div>
            <h3 className="mt-2 text-xs font-semibold text-[var(--fg)]">
              Log Release Note
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--fg-muted)]">
              Pick the client(s), instance(s), and paste or type your cases,
              root cause / task descriptions, and fixes / solutions.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold text-[var(--fg-subtle)]">
                STEP 02
              </span>
              <ClipboardCopy className="h-4 w-4 text-[var(--fg-muted)]" />
            </div>
            <h3 className="mt-2 text-xs font-semibold text-[var(--fg)]">
              Copy for GC
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--fg-muted)]">
              Copy the formatted release note in Viber (*bold*), Markdown
              (**bold**), or Plain Text — with bold case numbers and custom
              section labels ready to paste.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold text-[var(--fg-subtle)]">
                STEP 03
              </span>
              <CalendarCheck2 className="h-4 w-4 text-[var(--fg-muted)]" />
            </div>
            <h3 className="mt-2 text-xs font-semibold text-[var(--fg)]">
              JO Ready Export
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--fg-muted)]">
              Open JO Ready for any date to grab short work summaries,
              detailed Job Order descriptions, 30-minute time slots, or TSV/CSV
              exports.
            </p>
          </div>
        </div>
      </section>

      {/* 02 — Clients Dashboard & Workspace */}
      <section
        id="dashboard"
        className="scroll-mt-20 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
      >
        <div className="flex items-center gap-2">
          <LayoutGrid className="h-4 w-4 text-[var(--fg-muted)]" />
          <p className="micro-label">02 — Clients Dashboard &amp; Workspace</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--fg)]">
              Client Tiles &amp; Shared Instances
            </p>
            <p className="mt-1 leading-relaxed text-[var(--fg-muted)]">
              The Dashboard groups everything by client tile (e.g.{" "}
              <span className="font-mono">CW Home Depot</span>,{" "}
              <span className="font-mono">OFC</span>,{" "}
              <span className="font-mono">Parkmall</span>). When a single
              instance serves two clients (like OFC + Parkmall), you can attach
              secondary clients on one release note so it counts and appears in
              both workspaces.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--fg)]">
              Drafts, Promote &amp; Duplicate
            </p>
            <p className="mt-1 leading-relaxed text-[var(--fg-muted)]">
              Save unfinished notes as <span className="font-mono">Draft</span>{" "}
              and access them from the sidebar{" "}
              <span className="font-mono">Drafts</span> tab. When a Sandbox fix
              moves to Production, click{" "}
              <span className="font-mono">Promote -&gt; Prod</span> on the
              note card to spin up a new Prod release note pre-filled with the
              same cases.
            </p>
          </div>
        </div>
      </section>

      {/* 03 — Release Note Editor */}
      <section
        id="editor"
        className="scroll-mt-20 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
      >
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--fg-muted)]" />
          <p className="micro-label">03 — Release Note Editor</p>
        </div>

        <ul className="grid gap-2.5 text-xs text-[var(--fg-muted)] sm:grid-cols-2">
          <li className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
            <p className="font-semibold text-[var(--fg)]">
              Auto-Split Pasted Case Headers
            </p>
            <p className="mt-1 leading-relaxed">
              Paste a combined line like{" "}
              <span className="font-mono text-[11px]">
                CASE008236 - To display all serial...
              </span>{" "}
              into either Case # or Case Title and it automatically splits the
              case number and title.
            </p>
          </li>

          <li className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
            <p className="font-semibold text-[var(--fg)]">
              Custom Labels (Root Cause / Task Description &amp; Fixes / Solution)
            </p>
            <p className="mt-1 leading-relaxed">
              Every case lets you pick whether to label the sections as{" "}
              <span className="font-mono">Root Cause</span>,{" "}
              <span className="font-mono">Task Description</span>, or{" "}
              <span className="font-mono">Both</span>, and{" "}
              <span className="font-mono">Fixes</span>,{" "}
              <span className="font-mono">Solution</span>, or{" "}
              <span className="font-mono">Both</span>. Your selection carries into
              GC copy and Dashboard cards.
            </p>
          </li>

          <li className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
            <p className="font-semibold text-[var(--fg)]">
              Duplicate Case Detection &amp; Past Fixes
            </p>
            <p className="mt-1 leading-relaxed">
              Typing an existing Case # checks prior deployments and offers a
              one-click <span className="font-mono">Use Past Details</span>{" "}
              shortcut plus similar past issues lookup.
            </p>
          </li>

          <li className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
            <p className="font-semibold text-[var(--fg)]">
              Reusable Snippets &amp; Customizations
            </p>
            <p className="mt-1 leading-relaxed">
              Insert saved Root Cause / Fixes templates or save a new snippet
              directly from any case card, and attach Acumatica customization
              package versions and changelogs.
            </p>
          </li>
        </ul>
      </section>

      {/* 04 — JO Ready Converter */}
      <section
        id="jo-ready"
        className="scroll-mt-20 space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
      >
        <div className="flex items-center gap-2">
          <CalendarCheck2 className="h-4 w-4 text-[var(--fg-muted)]" />
          <p className="micro-label">04 — JO Ready Converter &amp; Timesheet</p>
        </div>

        {/* Highlighted Q&A Callout: Optional JO Log Saving */}
        <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-fg)]">
              <Info className="h-4 w-4" />
            </div>
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-[var(--fg)]">
                Do I need to save my JO Log? What happens if I don&apos;t?
              </p>
              <p className="leading-relaxed text-[var(--fg-muted)]">
                <strong className="text-[var(--fg)]">
                  Yes — it is 100% okay if you do not save your JO log.
                </strong>{" "}
                Your release notes live in their own tables and are never lost
                if you leave JO Ready without saving.
              </p>
              <ul className="space-y-1 pt-1 text-[var(--fg-muted)]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--fg)]" />
                  <span>
                    <strong className="text-[var(--fg)]">
                      Just copying descriptions?
                    </strong>{" "}
                    Every time you open a date in JO Ready, the table and
                    Job Order Description block are auto-generated fresh from
                    that day&apos;s release notes. Copy what you need and
                    close the page — no save required.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--fg)]" />
                  <span>
                    <strong className="text-[var(--fg)]">
                      What does &ldquo;Save JO Log&rdquo; actually store?
                    </strong>{" "}
                    Saving (or the automatic save triggered when you edit a
                    row) only remembers JO-specific tweaks for that date: your
                    chosen 30-minute Start/End slots, custom rows, row drag
                    order, and manual edits to the description textarea.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--fg)]" />
                  <span>
                    <strong className="text-[var(--fg)]">
                      Need a clean slate?
                    </strong>{" "}
                    Click <span className="font-mono">Reset from Notes</span> at
                    any time to discard saved JO tweaks for that date and
                    regenerate cleanly from your release notes (never deletes
                    any release note).
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--fg)]">
              Fixed Daily Rows &amp; 30-Min Time Slots
            </p>
            <p className="mt-1 leading-relaxed text-[var(--fg-muted)]">
              Every daily view automatically includes two fixed lines:{" "}
              <span className="font-mono">Dev Zoom Meeting</span> (8:30 AM –
              9:00 AM, 0.5h) and{" "}
              <span className="font-mono">Lunch Break</span> (12:00 PM – 1:00
              PM, unchecked by default). Rows automatically sort chronologically
              by Start Time, and any task spanning across Lunch (for example 9:00
              AM – 6:00 PM) automatically splits into a morning block ending at
              12:00 PM and a continuation from 1:00 PM onwards without duplicating
              its Job Order Description. Start and End dropdowns step cleanly in
              30-minute increments.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs">
            <p className="flex items-center gap-1.5 font-semibold text-[var(--fg)]">
              <GripVertical className="h-3.5 w-3.5" />
              Drag &amp; Drop Row Reordering + Range Exports
            </p>
            <p className="mt-1 leading-relaxed text-[var(--fg-muted)]">
              Grab the six-dot handle on the left of any row (or focus it and
              press <span className="font-mono">↑</span> /{" "}
              <span className="font-mono">↓</span>) to arrange rows in exact
              chronological order before copying{" "}
              <span className="font-mono">TSV</span> or{" "}
              <span className="font-mono">Copy JO Description</span>. Switch to{" "}
              <span className="font-mono">Range Export</span> at the top right
              for Weekly/Monthly Markdown, TSV, or CSV reports.
            </p>
          </div>
        </div>
      </section>

      {/* 05 — Global Search & Shortcuts */}
      <section
        id="search"
        className="scroll-mt-20 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
      >
        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-[var(--fg-muted)]" />
          <p className="micro-label">05 — Global Search &amp; Shortcuts</p>
        </div>
        <p className="text-xs leading-relaxed text-[var(--fg-muted)]">
          Press <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--fg)]">Ctrl</kbd>{" "}
          + <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--fg)]">K</kbd>{" "}
          (or click the top search bar) from anywhere in the app to search
          across Case #, Report ID, Title, Root Cause / Task Description, Fixes
          / Solution, Client Name, and Instance URLs, and copy any matching GC
          message with one click.
        </p>
      </section>

      {/* 06 — Admin, Import & Backups */}
      <section
        id="admin"
        className="scroll-mt-20 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
      >
        <div className="flex items-center gap-2">
          <Settings className="h-4 w-4 text-[var(--fg-muted)]" />
          <p className="micro-label">06 — Admin, Import &amp; Security</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--fg)]">
              Master Data &amp; Legacy Notepad Import
            </p>
            <p className="mt-1 leading-relaxed text-[var(--fg-muted)]">
              Manage Clients, Acumatica Instances (add, edit URLs/labels, or
              delete), Acumatica Versions, Developers, and reusable Snippets in{" "}
              <Link
                href="/admin"
                className="inline-flex items-center gap-0.5 font-medium text-[var(--fg)] underline underline-offset-2"
              >
                Admin &amp; Master Data
                <ArrowRight className="h-3 w-3" />
              </Link>
              . You can also bulk-import pasted notepad release notes or export
              a full JSON backup.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs">
            <p className="flex items-center gap-1.5 font-semibold text-[var(--fg)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Private Workspace &amp; Account Controls
            </p>
            <p className="mt-1 leading-relaxed text-[var(--fg-muted)]">
              Every account has its own scoped clients, release notes, snippets,
              and JO logs. You can update your display name or change your
              password anytime inside Admin &amp; Master Data.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
