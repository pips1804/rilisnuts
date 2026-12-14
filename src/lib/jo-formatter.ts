import { formatGCDate } from "@/lib/gc-formatter";
import {
  SERVICE_NATURE_OPTIONS,
  SERVICE_TYPE_OPTIONS,
  type JORow,
  type ReleaseNoteFull,
  type ServiceNature,
  type ServiceType,
} from "@/types/app";

function normalizeNature(value?: string | null): ServiceNature {
  if (
    value &&
    (SERVICE_NATURE_OPTIONS as readonly string[]).includes(value)
  ) {
    return value as ServiceNature;
  }
  return "Support";
}

function normalizeType(value?: string | null): ServiceType {
  if (value && (SERVICE_TYPE_OPTIONS as readonly string[]).includes(value)) {
    return value as ServiceType;
  }
  return "Development";
}

/**
 * Calculates decimal hours between HH:MM start and end times.
 * Returns 0 if inputs are incomplete or invalid.
 */
export function calculateHours(startTime: string, endTime: string): number {
  const startMatch = /^(\d{2}):(\d{2})$/.exec(startTime.trim());
  const endMatch = /^(\d{2}):(\d{2})$/.exec(endTime.trim());
  if (!startMatch || !endMatch) return 0;

  const startMins = Number(startMatch[1]) * 60 + Number(startMatch[2]);
  const endMins = Number(endMatch[1]) * 60 + Number(endMatch[2]);
  if (endMins <= startMins) return 0;

  return Math.round(((endMins - startMins) / 60) * 100) / 100;
}

export const FIXED_DEV_ZOOM_ROW_ID = "fixed-dev-zoom";
export const FIXED_LUNCH_ROW_ID = "fixed-lunch";

/**
 * Formats an HH:MM (24-hour) string as a 12-hour label (e.g. "08:30" -> "8:30 AM").
 */
export function formatTimeSlotLabel(hhmm: string): string {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return hhmm;
  const hour24 = Number(match[1]);
  const minute = match[2];
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${period}`;
}

export const JO_TIME_SLOT_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = Array.from({ length: 48 }, (_, index) => {
  const totalMinutes = index * 30;
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const mm = String(totalMinutes % 60).padStart(2, "0");
  const value = `${hh}:${mm}`;
  return { value, label: formatTimeSlotLabel(value) };
});

export function isFixedJORow(row: Pick<JORow, "id" | "isFixed">): boolean {
  return Boolean(
    row.isFixed ||
      row.id === FIXED_DEV_ZOOM_ROW_ID ||
      row.id === FIXED_LUNCH_ROW_ID
  );
}

export function createFixedDailyJORows(): [JORow, JORow] {
  return [
    {
      id: FIXED_DEV_ZOOM_ROW_ID,
      included: true,
      clientId: null,
      clientName: "Internal",
      serviceNature: "Internal",
      serviceType: "Meeting",
      workDescription: "Dev Zoom Meeting / Daily Sync",
      startTime: "08:30",
      endTime: "09:00",
      hours: 0.5,
      noteIds: [],
      caseNumbers: [],
      isFixed: true,
    },
    {
      id: FIXED_LUNCH_ROW_ID,
      included: false,
      clientId: null,
      clientName: "Internal",
      serviceNature: "Internal",
      serviceType: "Internal",
      workDescription: "Lunch Break",
      startTime: "12:00",
      endTime: "13:00",
      hours: 1,
      noteIds: [],
      caseNumbers: [],
      isFixed: true,
    },
  ];
}

/**
 * Ensures every daily JO table contains the fixed Dev Zoom (8:30-9:00) and
 * Lunch (12:00-1:00) rows without overwriting user edits or row ordering.
 */
export function ensureFixedDailyJORows(rows: JORow[]): JORow[] {
  const [defaultZoom, defaultLunch] = createFixedDailyJORows();
  let hasZoom = false;
  let hasLunch = false;

  const normalized = rows.map((row) => {
    const matchesZoom =
      row.id === FIXED_DEV_ZOOM_ROW_ID ||
      /dev\s*zoom/i.test(row.workDescription);
    const matchesLunch =
      row.id === FIXED_LUNCH_ROW_ID ||
      /\blunch\b/i.test(row.workDescription);

    if (matchesZoom) {
      hasZoom = true;
      return row.isFixed ? row : { ...row, isFixed: true };
    }
    if (matchesLunch) {
      hasLunch = true;
      return row.isFixed ? row : { ...row, isFixed: true };
    }
    return row;
  });

  const result = [...normalized];
  if (!hasZoom) {
    result.unshift(defaultZoom);
  }
  if (!hasLunch) {
    result.push(defaultLunch);
  }
  return result;
}

/**
 * Pure immutable row move for drag-and-drop or keyboard reordering.
 */
export function reorderJORows(
  rows: JORow[],
  fromIndex: number,
  toIndex: number
): JORow[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= rows.length ||
    toIndex >= rows.length
  ) {
    return rows;
  }
  const next = [...rows];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function isLunchJORow(
  row: Pick<JORow, "id" | "workDescription">
): boolean {
  return (
    row.id === FIXED_LUNCH_ROW_ID || /\blunch\b/i.test(row.workDescription)
  );
}

export function getLunchWindow(rows: JORow[]): { start: string; end: string } {
  const lunch = rows.find((r) => isLunchJORow(r));
  if (
    lunch &&
    /^\d{2}:\d{2}$/.test(lunch.startTime) &&
    /^\d{2}:\d{2}$/.test(lunch.endTime) &&
    lunch.startTime < lunch.endTime
  ) {
    return { start: lunch.startTime, end: lunch.endTime };
  }
  return { start: "12:00", end: "13:00" };
}

/**
 * Stably sorts JO rows chronologically by Start Time (then End Time),
 * keeping rows without a Start Time in their relative order at the bottom.
 */
export function sortJORowsByTime(rows: JORow[]): JORow[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const aHasStart = Boolean(a.row.startTime);
      const bHasStart = Boolean(b.row.startTime);
      if (aHasStart && !bHasStart) return -1;
      if (!aHasStart && bHasStart) return 1;
      if (!aHasStart && !bHasStart) return a.index - b.index;

      const startCmp = a.row.startTime.localeCompare(b.row.startTime);
      if (startCmp !== 0) return startCmp;

      const aEnd = a.row.endTime || "99:99";
      const bEnd = b.row.endTime || "99:99";
      const endCmp = aEnd.localeCompare(bEnd);
      if (endCmp !== 0) return endCmp;

      return a.index - b.index;
    })
    .map(({ row }) => row);
}

/**
 * Resolves overlaps with the Lunch Break window (e.g. 12:00-13:00):
 * - Tasks spanning across Lunch split into morning (ending at lunchStart)
 *   and afternoon continuation (starting at lunchEnd onwards).
 * - Tasks starting inside Lunch shift to start at lunchEnd.
 * - Tasks ending inside Lunch clamp to lunchStart.
 * Then stably sorts all rows chronologically by Start Time.
 */
export function resolveLunchOverlapsAndSort(rows: JORow[]): {
  rows: JORow[];
  splitCount: number;
  shiftedCount: number;
} {
  const { start: lunchStart, end: lunchEnd } = getLunchWindow(rows);
  const usedIds = new Set(rows.map((r) => r.id));
  const makeUniqueId = (base: string): string => {
    let candidate = base;
    let suffix = 2;
    while (usedIds.has(candidate)) {
      candidate = `${base}${suffix}`;
      suffix++;
    }
    usedIds.add(candidate);
    return candidate;
  };

  let splitCount = 0;
  let shiftedCount = 0;
  const resolved: JORow[] = [];

  for (const row of rows) {
    if (isLunchJORow(row) || !row.startTime) {
      resolved.push(row);
      continue;
    }

    // Case 1: Starts during Lunch (lunchStart <= startTime < lunchEnd)
    if (row.startTime >= lunchStart && row.startTime < lunchEnd) {
      const nextEnd = row.endTime && row.endTime > lunchEnd ? row.endTime : "";
      resolved.push({
        ...row,
        startTime: lunchEnd,
        endTime: nextEnd,
        hours: nextEnd ? calculateHours(lunchEnd, nextEnd) : 0,
      });
      shiftedCount++;
      continue;
    }

    // Case 2: Spans across Lunch (startTime < lunchStart && endTime > lunchEnd)
    if (row.startTime < lunchStart && row.endTime && row.endTime > lunchEnd) {
      resolved.push({
        ...row,
        endTime: lunchStart,
        hours: calculateHours(row.startTime, lunchStart),
      });
      resolved.push({
        ...row,
        id: makeUniqueId(`${row.id}__pm`),
        startTime: lunchEnd,
        endTime: row.endTime,
        hours: calculateHours(lunchEnd, row.endTime),
        noteIds: [],
        caseNumbers: [],
        isFixed: false,
        isLunchSplitContinuation: true,
        splitParentId: row.id,
      });
      splitCount++;
      continue;
    }

    // Case 3: Starts before Lunch and ends inside Lunch (lunchStart < endTime <= lunchEnd)
    if (
      row.startTime < lunchStart &&
      row.endTime &&
      row.endTime > lunchStart &&
      row.endTime <= lunchEnd
    ) {
      resolved.push({
        ...row,
        endTime: lunchStart,
        hours: calculateHours(row.startTime, lunchStart),
      });
      shiftedCount++;
      continue;
    }

    resolved.push(row);
  }

  return {
    rows: sortJORowsByTime(resolved),
    splitCount,
    shiftedCount,
  };
}

function cleanFixSentence(fixes: string): string {
  const trimmed = fixes.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  return trimmed.endsWith(".") ? trimmed.slice(0, -1) : trimmed;
}

function deriveShortWorkSummary(
  notes: ReleaseNoteFull[]
): { summary: string; caseNumbers: string[]; nature: ServiceNature; type: ServiceType } {
  const allCases = notes.flatMap((n) =>
    [...n.cases].sort((a, b) => a.sort_order - b.sort_order)
  );
  const caseNumbers = allCases.map((c) => c.case_number.trim()).filter(Boolean);

  const firstCase = allCases[0];
  const nature = normalizeNature(firstCase?.service_nature);
  const type = normalizeType(firstCase?.service_type);

  if (allCases.length === 0) {
    return {
      summary: "Acumatica deployment / maintenance",
      caseNumbers,
      nature,
      type,
    };
  }

  if (allCases.length === 1) {
    const fixText = cleanFixSentence(firstCase.fixes);
    const titleText = firstCase.title.trim();
    const base = fixText.length > 0 && fixText.length <= 72 ? fixText : titleText;
    const summary = caseNumbers[0] ? `${base}: ${caseNumbers[0]}` : base;
    return { summary, caseNumbers, nature, type };
  }

  const custNames = notes
    .flatMap((n) => n.customizations || [])
    .map((cu) => cu.customization_name.trim())
    .filter(Boolean);

  const caseList = caseNumbers.join(", ");
  if (custNames.length > 0) {
    return {
      summary: `Customization & fixes (${custNames[0]}): ${caseList}`,
      caseNumbers,
      nature,
      type,
    };
  }

  const shortTitles = allCases
    .slice(0, 2)
    .map((c) => c.title.trim())
    .filter(Boolean)
    .join(" / ");
  const suffix = allCases.length > 2 ? ` (+${allCases.length - 2} more)` : "";
  return {
    summary: `${shortTitles}${suffix}: ${caseList}`,
    caseNumbers,
    nature,
    type,
  };
}

/**
 * Groups release notes by Client (or combined client group) and generates editable JO rows.
 */
export function buildJORowsFromNotes(notes: ReleaseNoteFull[]): JORow[] {
  const groups = new Map<string, ReleaseNoteFull[]>();

  for (const note of notes) {
    const noteClients = note.clients?.length ? note.clients : [note.client];
    const key = [...noteClients]
      .map((c) => c.id)
      .sort()
      .join("+");
    const existing = groups.get(key) ?? [];
    existing.push(note);
    groups.set(key, existing);
  }

  const rows: JORow[] = [];

  for (const clientNotes of groups.values()) {
    const firstNote = clientNotes[0];
    const noteClients = firstNote.clients?.length
      ? firstNote.clients
      : [firstNote.client];
    const clientName = noteClients
      .map((c) => (c.jo_client_name || c.name).trim())
      .filter(Boolean)
      .join(" / ");
    const { summary, caseNumbers, nature, type } = deriveShortWorkSummary(clientNotes);

    rows.push({
      id: `client-${noteClients.map((c) => c.id).join("-")}`,
      included: true,
      clientId: firstNote.client_id,
      clientName,
      serviceNature: nature,
      serviceType: type,
      workDescription: summary,
      startTime: "",
      endTime: "",
      hours: 0,
      noteIds: clientNotes.map((n) => n.id),
      caseNumbers,
    });
  }

  return rows;
}

/**
 * Generates the multi-line detailed Job Order Description block ready for pasting.
 */
export function buildJODescriptionBlock(
  rows: JORow[],
  notes: ReleaseNoteFull[]
): string {
  const includedRows = rows.filter((r) => r.included);
  if (includedRows.length === 0) return "";

  const notesById = new Map(notes.map((n) => [n.id, n]));
  const includedIds = new Set(includedRows.map((r) => r.id));
  const sections: string[] = [];

  for (const row of includedRows) {
    if (
      row.isLunchSplitContinuation &&
      row.splitParentId &&
      includedIds.has(row.splitParentId)
    ) {
      continue;
    }

    const rowNotes = row.noteIds
      .map((id) => notesById.get(id))
      .filter((n): n is ReleaseNoteFull => Boolean(n));

    if (rowNotes.length === 0) {
      // Custom / meeting row
      if (row.workDescription.trim()) {
        const prefix =
          row.clientName && row.clientName !== "Internal"
            ? `${row.clientName}: `
            : "";
        sections.push(`${prefix}${row.workDescription.trim()}`);
      }
      continue;
    }

    const lines: string[] = [];
    if (includedRows.length > 1) {
      lines.push(`[${row.clientName}]`);
    }
    if (row.workDescription.trim()) {
      lines.push(row.workDescription.trim());
    }

    const cases = rowNotes.flatMap((n) =>
      [...n.cases].sort((a, b) => a.sort_order - b.sort_order)
    );

    for (const c of cases) {
      const header = [c.case_number.trim(), c.title.trim()]
        .filter(Boolean)
        .join(" – ");
      if (header) lines.push(header);

      const fixSentence = cleanFixSentence(c.fixes);
      const reportParts: string[] = [];
      if (c.report_id && c.report_id.trim()) {
        reportParts.push(`Report ID: ${c.report_id.trim()}`);
      }
      if (c.report_name && c.report_name.trim()) {
        reportParts.push(`Report Name: ${c.report_name.trim()}`);
      }

      const detailLine =
        reportParts.length > 0
          ? `${fixSentence} (${reportParts.join(", ")}).`
          : `${fixSentence}.`;
      lines.push(detailLine);
    }

    const customizations = rowNotes.flatMap((n) => n.customizations || []);
    for (const cust of customizations) {
      if (cust.customization_name.trim() && cust.version_deployed.trim()) {
        const verTransition = cust.version_before?.trim()
          ? `${cust.version_before.trim()} -> ${cust.version_deployed.trim()}`
          : cust.version_deployed.trim();
        lines.push(`Customization Deployed: ${cust.customization_name.trim()} (${verTransition})`);
      }
    }

    sections.push(lines.join("\n"));
  }

  return sections.join("\n\n");
}

/**
 * Formats included JO rows as Tab-Separated Values for quick spreadsheet/portal pasting.
 */
export function formatJORowsAsTSV(rows: JORow[]): string {
  const header = [
    "Service Nature",
    "Service Type",
    "Client Name",
    "Work Description",
    "Start Time",
    "End Time",
    "Hours",
  ].join("\t");

  const body = rows
    .filter((r) => r.included)
    .map((r) =>
      [
        r.serviceNature,
        r.serviceType,
        r.clientName,
        r.workDescription.replace(/[\r\n\t]+/g, " "),
        r.startTime,
        r.endTime,
        r.hours > 0 ? String(r.hours) : "",
      ].join("\t")
    );

  return [header, ...body].join("\n");
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/\r\n/g, "\n");
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Formats a multi-day list of release notes into a structured Markdown accomplishment summary.
 */
export function formatDateRangeAsMarkdown(notes: ReleaseNoteFull[]): string {
  if (notes.length === 0) return "";
  const sorted = [...notes].sort((a, b) =>
    b.release_date.localeCompare(a.release_date)
  );
  const byDate = new Map<string, ReleaseNoteFull[]>();
  for (const n of sorted) {
    const existing = byDate.get(n.release_date) ?? [];
    existing.push(n);
    byDate.set(n.release_date, existing);
  }

  const blocks: string[] = [];
  for (const [isoDate, dateNotes] of byDate.entries()) {
    const lines: string[] = [`## ${formatGCDate(isoDate)}`];
    for (const note of dateNotes) {
      const clientLabel = (
        note.clients?.length ? note.clients : [note.client]
      )
        .map((c) => c.jo_client_name || c.name)
        .join(" / ");
      const envLabel =
        note.instances.length > 0
          ? ` (${note.instances.map((i) => i.label).join(", ")})`
          : "";
      lines.push(`- **${clientLabel}**${envLabel} — ${note.acu_version}`);
      for (const c of [...note.cases].sort((a, b) => a.sort_order - b.sort_order)) {
        const fixSummary = cleanFixSentence(c.fixes);
        lines.push(`  - \`${c.case_number}\` ${c.title}: ${fixSummary}.`);
      }
    }
    blocks.push(lines.join("\n"));
  }
  return blocks.join("\n\n");
}

/**
 * Formats a multi-day list of release notes into RFC-4180 CSV rows (one row per case).
 */
export function formatDateRangeAsCSV(notes: ReleaseNoteFull[]): string {
  const header = [
    "Release Date",
    "Client",
    "Environment",
    "Acu Version",
    "Developer",
    "Status",
    "Case Number",
    "Title",
    "Fixes",
    "Report ID",
  ]
    .map(escapeCsvCell)
    .join(",");

  const sorted = [...notes].sort((a, b) =>
    b.release_date.localeCompare(a.release_date)
  );

  const lines: string[] = [header];
  for (const note of sorted) {
    const clientLabel = (note.clients?.length ? note.clients : [note.client])
      .map((c) => c.jo_client_name || c.name)
      .join(" / ");
    const envLabel = note.instances.map((i) => i.label).join(", ");
    const sortedCases = [...note.cases].sort(
      (a, b) => a.sort_order - b.sort_order
    );
    if (sortedCases.length === 0) {
      lines.push(
        [
          formatGCDate(note.release_date),
          clientLabel,
          envLabel,
          note.acu_version,
          note.dev_name,
          note.status,
          "",
          "",
          "",
          "",
        ]
          .map(escapeCsvCell)
          .join(",")
      );
      continue;
    }

    for (const c of sortedCases) {
      lines.push(
        [
          formatGCDate(note.release_date),
          clientLabel,
          envLabel,
          note.acu_version,
          note.dev_name,
          note.status,
          c.case_number,
          c.title,
          c.fixes,
          c.report_id ?? "",
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
  }

  return lines.join("\n");
}

/**
 * Formats a multi-day list of release notes into Tab-Separated Values for Excel/Google Sheets paste.
 */
export function formatDateRangeAsTSV(notes: ReleaseNoteFull[]): string {
  const header = [
    "Release Date",
    "Client",
    "Environment",
    "Case Number",
    "Title",
    "Fixes",
    "Developer",
  ].join("\t");

  const sorted = [...notes].sort((a, b) =>
    b.release_date.localeCompare(a.release_date)
  );

  const sanitize = (s: string) => s.replace(/[\r\n\t]+/g, " ").trim();
  const lines: string[] = [header];
  for (const note of sorted) {
    const clientLabel = (note.clients?.length ? note.clients : [note.client])
      .map((c) => c.jo_client_name || c.name)
      .join(" / ");
    const envLabel = note.instances.map((i) => i.label).join(", ");
    for (const c of [...note.cases].sort((a, b) => a.sort_order - b.sort_order)) {
      lines.push(
        [
          formatGCDate(note.release_date),
          sanitize(clientLabel),
          sanitize(envLabel),
          sanitize(c.case_number),
          sanitize(c.title),
          sanitize(c.fixes),
          sanitize(note.dev_name),
        ].join("\t")
      );
    }
  }
  return lines.join("\n");
}
