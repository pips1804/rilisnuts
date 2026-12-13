# Acumatica Release Notes Manager — Project Plan

A personalized, minimal, and fast web application designed to replace manual notepad files for tracking, organizing, and exporting Acumatica release notes by client, with built-in **GC Extraction** and **Daily JO (Job Order) Ready** conversion.

## 1. Project Overview & Goals

* **Purpose:** Centralize daily Acumatica release notes, categorize them by client, provide one-click formatted extraction for Group Chat (GC) announcements, and convert daily completed tasks into **Job Order (JO) Ready** summaries.

* **Design Philosophy:** Clean, distraction-free, minimal UI powered by **Bryl Lim's Minimal Design Skill** (`bryl-minimal-design`), supporting both **Light and Dark modes** and full **Web-to-Mobile responsiveness**.

* **Core Workflow:** Select Client & Instance $\rightarrow$ Add Case(s) with required Root Cause & Fixes $\rightarrow$ Preview live GC format $\rightarrow$ Save to Supabase & Copy to Clipboard $\rightarrow$ End-of-day **Convert to JO Ready** for timesheet/JO entry.

## 2. Tech Stack & Setup

| Layer | Technology | Rationale | 
| ----- | ----- | ----- | 
| **Frontend Framework** | Next.js (App Router) or React + Vite | Fast, modern, easy to deploy on Vercel. | 
| **Styling & UI** | Tailwind CSS + `bryl-minimal-design` | Minimalist aesthetic, clean typography, built-in dark mode (`class` strategy). | 
| **Icons** | Lucide React | Crisp, lightweight icons that fit minimal UI. | 
| **Database & Auth** | **Supabase** (PostgreSQL) | Relational tables for clients/instances/notes, full-text search, and simple Auth. | 
| **State / Fetching** | TanStack Query (React Query) or native Next.js Server Actions | Smooth caching, instant search, and optimistic updates. | 
| **Hosting** | Vercel | Seamless integration with GitHub and Supabase. | 

### UI Skill Setup

Before generating UI components with your AI coding assistant, install the design skill in your project workspace:

```bash
git clone https://github.com/bryllim/bryl-minimal-design .claude/skills/bryl-minimal-design
```

### Supabase MCP Integration

> **Note:** Use the **Supabase MCP (Model Context Protocol)** server in your AI coding workspace (e.g., Claude Code / Cursor) to handle database operations directly—including creating tables, running SQL migrations, configuring Row Level Security (RLS), seeding initial client data, and inspecting schemas without manually switching back and forth to the Supabase dashboard.

## 3. Database Schema (Supabase / PostgreSQL)

A normalized relational schema ensures you never have to re-type client names, Acumatica versions, or instance URLs.

### `clients`

Stores client master data.

* `id` (uuid, PK)

* `name` (text, unique, not null) — Short name for Release Notes, e.g., `OFC`, `Apptech`, `BJMerc`, `TW`, `Besterm`

* `jo_client_name` (text, nullable) — Formal client name for Job Orders, e.g., `Oversea Feeds Corporation`, `APPTechnology Experts...`

* `default_acu_version` (text) — e.g., `2026R1 26.101.0225`

* `is_active` (boolean, default `true`)

* `created_at` (timestamptz)

### `client_instances`

Stores selectable environments/links per client.

* `id` (uuid, PK)

* `client_id` (uuid, FK $\rightarrow$ `clients.id`, on delete cascade)

* `label` (text, not null) — e.g., `Prod`, `Sandbox`, `Demo`, `On Prem`

* `url` (text, not null) — e.g., `https://ofc-sandbox-26-1.acumatica.com/`

* `created_at` (timestamptz)

### `developers` *(or App Settings)*

* `id` (uuid, PK)

* `name` (text, not null) — e.g., `JP`

* `is_default` (boolean, default `false`)

### `release_notes`

The main header record for a release note.

* `id` (uuid, PK)

* `client_id` (uuid, FK $\rightarrow$ `clients.id`)

* `acu_version` (text, not null) — Auto-filled from client default, editable per note.

* `instance_ids` (uuid[] or join table `release_note_instances`) — Supports selecting one or multiple instances (e.g., `On Prem and Sandbox`).

* `release_date` (date, not null, default `CURRENT_DATE`)

* `dev_name` (text, not null, default `'JP'`)

* `status` (text, default `'published'`) — `'draft'` | `'published'`

* `created_at` (timestamptz)

* `updated_at` (timestamptz)

### `release_note_cases`

Supports one or multiple cases under a single release note.

* `id` (uuid, PK)

* `release_note_id` (uuid, FK $\rightarrow$ `release_notes.id`, on delete cascade)

* `case_number` (text, not null) — e.g., `CASE008231` (can support multiple comma-separated if grouped)

* `title` (text, not null) — e.g., `PROD 26R1: ALPHALIST OF W/HOLDING TAX`

* `root_cause` (text, **not null**) — Required field.

* `fixes` (text, **not null**) — Required field.

* `report_id` (text, nullable) — Optional (e.g., `BR1601EY and BR1601ES`).

* `report_name` (text, nullable) — Optional (e.g., `Sales Order Service`).

* `notes` (text, nullable) — Optional extra remarks.

* `service_nature` (text, nullable) — Optional JO metadata (e.g., `Support`, `Consulting`, `Internal`).

* `service_type` (text, nullable) — Optional JO metadata (e.g., `Development`, `Internal`).

* `sort_order` (int, default `0`)

### `customization_updates` *(Optional Section per Release Note)*

Based on your TW and BJMerc notes, this cleanly tracks Acumatica customization package deployments.

* `id` (uuid, PK)

* `release_note_id` (uuid, FK $\rightarrow$ `release_notes.id`, on delete cascade)

* `customization_name` (text) — e.g., `Apptech Customization`, `BIR Customization`

* `version_before` (text) — e.g., `26.01.100.001.002`

* `version_deployed` (text) — e.g., `26.01.100.001.005`

* `changelog` (jsonb) — Array of `{ version: string, changes: string[] }`

## 4. Core Features

### 4.1. Client-Categorized Workspace

* **Sidebar (Desktop) / Drawer (Mobile):** Lists all clients with a badge showing the total release notes count.

* **"All Notes" View:** Chronological feed of all recent deployments across all clients.

* **Client View:** Clicking a client filters the feed and shows quick-access links to their Prod/Sandbox/Demo instances at the top.

### 4.2. Fast Search & Filtering

* **Global Search Bar (`Ctrl + K` / `Cmd + K`):** Instant search across:

  * Case Numbers (`CASE008231`)

  * Report IDs (`BR1601EY`)

  * Keywords in Title, Root Cause, or Fixes (e.g., `"OtherBusinessTable"`, `"Modern UI"`, `"VAT"`)

  * Client Name & Acu Version

* **Filter Chips:** Filter by Date Range, Client, Environment (`Prod`, `Sandbox`, `On Prem`), or Dev.

### 4.3. Structured Release Note Editor

* **Smart Auto-Fill:** Selecting a Client automatically populates the latest `Acu Version` and loads that client's `Instances` into a dropdown/multi-select.

* **Validation Rules:**

  * `Root Cause` and `Fixes` are **strictly required** before saving or exporting.

  * `Report ID`, `Report Name`, `Notes`, and `Customization Version` are **optional** (hidden behind clean "+ Add Report ID" or "+ Add Customization Version" toggles to keep the form uncluttered).

* **Multi-Case Support:** Easily click "+ Add Another Case" to bundle multiple cases into one daily release note.

### 4.4. GC Template Extractor (One-Click Copy)

Generates the exact format required for your Group Chat (defaulting to Viber bold syntax), with a live preview pane and a **"Copy for GC"** button.

#### Default Output Template (Viber):

```text
*-Release Note-*
Client Name: *OFC*
Acu Version: 2026R1 26.101.0225
Instance: Sandbox (https://ofc-sandbox-26-1.acumatica.com/)
Release date: 12-11-2026
Dev: *JP*

CASE008231 - PROD 26R1: ALPHALIST OF W/HOLDING TAX
*Root Cause:* Outdated version of the Other Business Partner table causing of error "Cannot resolve the table name: [OtherBP.OtherBusinessTable]"
*Fixes:* Reload the Other Business Partner table
*Report ID:* BR1601EY and BR1601ES
```

*(Note: If `Report ID` is empty, that line is automatically omitted from the extracted text.)*

* **Format Switcher:** Toggle output syntax depending on your GC platform:

  * **Viber / WhatsApp (Default):** `*Bold*`

  * **Telegram / Discord / Teams:** `**Bold**`

  * **Plain Text:** No markdown symbols.

### 4.5. Daily "JO Ready" (Job Order) Converter

A dedicated **"Convert to JO Ready"** button in the top navigation bar (and on any daily view) that pulls all tasks completed for a selected day and formats them to match your Project Time Information / Job Order portal.

* **Date Filter:** Defaults to **Today**, with a date picker to generate JO entries for any previous day.

* **Task Grouping:** Automatically groups the day's release notes and cases by **Client** (displaying the client's formal `jo_client_name` if set).

* **Editable JO Table Preview:** Mirrors your JO portal columns so you can review and copy line-by-line:

  * **Service Nature / Service Type:** Quick dropdowns (e.g., `Support` / `Consulting` / `Internal` + `Development` / `Internal`).

  * **Client Name:** Auto-mapped from the client record.

  * **Work Description (Short Summary):** Auto-generated concise summary of the case(s) for that client (e.g., `Reload table of the RPX form` or `Migrating of Customizations from 25R1 to 26R1: CASE007723, CASE008058`). Includes a **Copy** button per row.

  * **Start Time / End Time / # of Hours:** Optional quick time-slot inputs (with auto-calculated total hours) if you want to plan your daily timesheet rows (including quick-add buttons for `Dev Zoom Meeting` or `Lunch`).

* **Job Order Description (Detailed Block):** Auto-generates the full, multi-line description box combining all selected tasks for the day, ready to paste directly into the `Job Order Description` field:

```text
Reload table of the RPX form: CASE008231
CASE008231 – PROD 26R1: ALPHALIST OF W/HOLDING TAX
Reloaded the Other Business Partner table to resolve the outdated table version error (Report ID: BR1601EY, BR1601ES).
```

* **Editable Before Copy:** Both the `Work Description` rows and the `Job Order Description` textarea are live-editable before clicking **Copy JO Description**, so you can tweak wording on the fly without altering your saved release notes.

### 4.6. Admin / Management Panel

A dedicated `/admin` page to manage reusable data:

* **Clients Manager:** Add, edit, or archive clients; set short name, formal `JO Client Name`, and default Acumatica version.

* **Instances Manager:** Add/edit environment labels (`Prod`, `Sandbox`, `Demo`, `On Prem`) and URLs per client.

* **Acumatica Versions Manager:** Maintain a quick-pick list of versions (e.g., `2026R1 26.101.0225`, `2026R1 26.100.0175.4`).

* **Profile / Defaults:** Set default Developer name (`JP`) and default GC copy format (default: Viber `*Bold*`).

### 4.7. Light & Dark Mode + Mobile Responsiveness

* **Theme Toggle:** System-aware Light/Dark mode switch in the top bar.

* **Responsive Layout:**

  * **Desktop:** 3-pane or 2-pane layout (Client Sidebar + Notes List / Editor + Live GC Preview).

  * **Mobile:** Collapsible client drawer, stacked cards, sticky bottom "New Note", "Copy for GC", and "JO Ready" buttons.

## 5. Recommended Value-Add Features

These additions will make your daily workflow significantly faster:

1. **Duplicate / Promote to Prod Button:**

   * When you deploy a fix to `Sandbox` today and promote it to `Prod` tomorrow, click **"Duplicate"** to clone all cases, then just switch the Instance from `Sandbox` to `Prod` and update the date.

2. **Auto-Fill "Version Before Deployment":**

   * If you use the optional Customization Version tracker, the app automatically looks up the last `Deployed Version` for that client + customization and pre-fills `Version Before Deployment`.

3. **Draft Auto-Save:**

   * As you work through cases during the day, save notes as **Draft** (auto-saved locally or in Supabase). At the end of the day, hit **Publish & Copy for GC** and then **Convert to JO Ready**.

4. **Legacy `.txt` Importer (Admin Tool):**

   * A simple textarea where you can paste your old `Release Notesss.txt` entries and parse them into structured Supabase records so you don't lose your historical knowledge base.

5. **Quick-Open Instance Links:**

   * Clicking an instance badge (e.g., `Sandbox ↗`) on any note or client header opens the Acumatica instance directly in a new tab.

6. **Personal Knowledge Base ("Similar Issues"):**

   * Because `Root Cause` and `Fixes` are structured and searchable, you can instantly look up how you previously fixed an Acumatica error (e.g., `"FieldState"` or `"Object reference"`).

## 6. UI / UX Wireframe Structure (`bryl-minimal-design`)

* **Typography:** Clean sans-serif (`Inter` or `Geist Sans`) for UI, monospace (`Geist Mono` or `JetBrains Mono`) for Case IDs, Acu Versions, Report IDs, and the GC Preview box.

* **Color Palette:**

  * **Light Mode:** Crisp white (`#FFFFFF`) background, subtle off-white (`#FAFAFA`) sidebar, hairline borders (`#E5E5E5`), high-contrast slate text (`#0A0A0A`).

  * **Dark Mode:** Deep neutral (`#0A0A0A`) background, elevated card surfaces (`#141414`), subtle borders (`#262626`), soft white text (`#EDEDED`).

* **Key Pages:**

  1. `/` — Main Dashboard (Sidebar + Search Bar + Client Release Notes Feed + "JO Ready" Button).

  2. `/notes/new` & `/notes/[id]/edit` — Split-screen Editor (Left: Form, Right: Live GC Preview).

  3. `/jo-ready` *(or Modal)* — Daily Job Order Converter (Date picker, Work Description table with per-row copy, and editable Job Order Description block).

  4. `/admin` — Tabbed management for Clients, Instances, Versions, and Settings.

  5. `/login` — Simple Supabase Auth screen (Email/Password or Magic Link) to keep your notes private.

## 7. Phased Implementation Roadmap

### Phase 1: Foundation & Database

* [ ] Initialize project (Next.js + Tailwind CSS) and clone `bryl-minimal-design` skill.

* [ ] Connect **Supabase MCP** to the workspace, create tables (`clients`, `client_instances`, `release_notes`, `release_note_cases`, `customization_updates`), and configure Row Level Security (RLS) via MCP.

* [ ] Implement Light/Dark mode toggle and responsive layout shell.

### Phase 2: Admin & Master Data

* [ ] Build `/admin` page for CRUD operations on Clients (including `JO Client Name`), Instances, and Acumatica Versions.

* [ ] Seed initial clients from your existing notepad (`Apptech`, `BJMerc`, `TW`, `AM Oreta & Co., Inc.`, `Besterm`, `OFC/Parkmall`) using Supabase MCP.

### Phase 3: Release Notes Editor & GC Extractor

* [ ] Build the Release Note creation/editing form with dynamic multi-case support.

* [ ] Enforce required validation on `Root Cause` and `Fixes`, optional toggle for `Report ID` and `Customization Version`.

* [ ] Build the Live GC Preview panel and One-Click Copy (defaulting to Viber `*Bold*`, with Telegram/Plain Text options).

### Phase 4: Daily "JO Ready" Converter

* [ ] Build the `/jo-ready` view/modal with daily date filtering.

* [ ] Auto-generate concise **Work Description** rows per client/task and the detailed **Job Order Description** text block.

* [ ] Add optional time-slot planning (`Start Time`, `End Time`, `# of Hours`) and one-click copy buttons for both rows and the full JO description.

### Phase 5: Search, Filtering & Polish

* [ ] Implement global search (`Cmd/Ctrl + K`) across Case IDs, Report IDs, Root Causes, and Fixes.

* [ ] Add "Duplicate Note" and "Draft/Published" status.

* [ ] Test mobile responsiveness across all views and deploy to Vercel.