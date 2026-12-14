import type {
  CustomizationUpdateItem,
  ParsedLegacyCase,
  ParsedLegacyNote,
} from "@/types/app";

function stripFormatting(value: string): string {
  return value
    .replace(/^\*{1,2}|\*{1,2}$/g, "")
    .replace(/\*\*/g, "")
    .replace(/(^|\s)\*([^*]+)\*(\s|$)/g, "$1$2$3")
    .trim();
}

/**
 * Parses common release note date strings (MM-DD-YYYY, MM/DD/YYYY, YYYY-MM-DD)
 * into ISO YYYY-MM-DD. Falls back to today's date with a warning if unparseable.
 */
export function parseLegacyDate(raw: string): { iso: string; valid: boolean } {
  const cleaned = stripFormatting(raw);

  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(cleaned);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return {
      iso: `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`,
      valid: true,
    };
  }

  const mdyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(cleaned);
  if (mdyMatch) {
    const [, m, d, y] = mdyMatch;
    return {
      iso: `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`,
      valid: true,
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  return { iso: today, valid: false };
}

/**
 * Splits a raw Release Notes notepad dump by `-Release Note-` headers and parses
 * each entry into structured client, metadata, cases, and customization updates.
 */
export function parseLegacyReleaseNotes(rawText: string): ParsedLegacyNote[] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  // Split whenever a line looks like *-Release Note-* or -Release Note- or Release Note
  const blocks = normalized
    .split(/(?=^(?:\*{0,2}-?\s*Release\s*Note\s*-?\*{0,2})\s*$)/gim)
    .map((b) => b.trim())
    .filter(Boolean);

  const results: ParsedLegacyNote[] = [];

  for (const block of blocks) {
    const lines = block.split("\n");
    const warnings: string[] = [];
    const rawHeader = lines[0]?.trim() ?? "";

    let clientName = "";
    let acuVersion = "";
    let instanceText = "";
    let releaseDate = new Date().toISOString().slice(0, 10);
    let devName = "JP";

    const cases: ParsedLegacyCase[] = [];
    const customizations: CustomizationUpdateItem[] = [];

    let currentCase: ParsedLegacyCase | null = null;
    let activeField: "root_cause" | "fixes" | "notes" | null = null;

    let currentCust: CustomizationUpdateItem | null = null;
    let inChangelog = false;

    const flushCase = () => {
      if (currentCase) {
        if (!currentCase.root_cause.trim()) {
          warnings.push(
            `Case ${currentCase.case_number} is missing ${currentCase.root_cause_label ?? "Root Cause"}`
          );
        }
        if (!currentCase.fixes.trim()) {
          warnings.push(
            `Case ${currentCase.case_number} is missing ${currentCase.fixes_label ?? "Fixes"}`
          );
        }
        cases.push(currentCase);
        currentCase = null;
        activeField = null;
      }
    };

    const flushCust = () => {
      if (currentCust && (currentCust.customization_name || currentCust.version_deployed)) {
        customizations.push(currentCust);
        currentCust = null;
        inChangelog = false;
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) {
        activeField = null;
        continue;
      }

      // Skip header line
      if (/^\*{0,2}-?\s*Release\s*Note\s*-?\*{0,2}$/i.test(line)) {
        continue;
      }

      const cleanLine = line.replace(/\*/g, "");

      // Header metadata
      if (/^Client\s*Name\s*:/i.test(cleanLine)) {
        clientName = stripFormatting(cleanLine.replace(/^Client\s*Name\s*:/i, ""));
        continue;
      }
      if (/^Acu(?:matica)?\s*Version\s*:/i.test(cleanLine)) {
        acuVersion = stripFormatting(
          cleanLine.replace(/^Acu(?:matica)?\s*Version\s*:/i, "")
        );
        continue;
      }
      if (/^Instance(?:s)?\s*:/i.test(cleanLine)) {
        instanceText = stripFormatting(cleanLine.replace(/^Instance(?:s)?\s*:/i, ""));
        continue;
      }
      if (/^Release\s*date\s*:/i.test(cleanLine)) {
        const rawDate = cleanLine.replace(/^Release\s*date\s*:/i, "").trim();
        const parsed = parseLegacyDate(rawDate);
        releaseDate = parsed.iso;
        if (!parsed.valid) {
          warnings.push(`Could not parse release date "${rawDate}", defaulted to today.`);
        }
        continue;
      }
      if (/^Dev(?:eloper)?\s*:/i.test(cleanLine)) {
        devName = stripFormatting(cleanLine.replace(/^Dev(?:eloper)?\s*:/i, "")) || "JP";
        continue;
      }

      // Customization block
      if (/^Customization\s*:/i.test(cleanLine)) {
        flushCase();
        flushCust();
        currentCust = {
          customization_name: stripFormatting(
            cleanLine.replace(/^Customization\s*:/i, "")
          ),
          version_before: "",
          version_deployed: "",
          changelog: [],
          sort_order: customizations.length,
        };
        inChangelog = false;
        continue;
      }
      if (currentCust && /^Version\s*Before\s*:/i.test(cleanLine)) {
        currentCust.version_before = stripFormatting(
          cleanLine.replace(/^Version\s*Before\s*:/i, "")
        );
        continue;
      }
      if (currentCust && /^Version\s*Deployed\s*:/i.test(cleanLine)) {
        currentCust.version_deployed = stripFormatting(
          cleanLine.replace(/^Version\s*Deployed\s*:/i, "")
        );
        continue;
      }
      if (currentCust && /^Changelog\s*:/i.test(cleanLine)) {
        inChangelog = true;
        continue;
      }
      if (currentCust && inChangelog) {
        if (line.startsWith("-")) {
          const item = line.slice(1).trim();
          if (currentCust.changelog.length === 0) {
            currentCust.changelog.push({
              version: currentCust.version_deployed || "1.0",
              changes: [item],
            });
          } else {
            currentCust.changelog[currentCust.changelog.length - 1].changes.push(item);
          }
        } else {
          currentCust.changelog.push({
            version: cleanLine.replace(/^v/i, ""),
            changes: [],
          });
        }
        continue;
      }

      // Case header line e.g. CASE008231 - PROD 26R1: ALPHALIST OF W/HOLDING TAX
      const caseMatch = /^(CASE\d+(?:\s*,\s*CASE\d+)*)\s*[-–:]\s*(.+)$/i.exec(
        cleanLine
      );
      if (caseMatch) {
        flushCase();
        flushCust();
        currentCase = {
          case_number: caseMatch[1].trim().toUpperCase(),
          title: caseMatch[2].trim(),
          root_cause: "",
          fixes: "",
        };
        activeField = null;
        continue;
      }

      if (currentCase) {
        // Root Cause / Task Description (or both, e.g. "Root Cause / Task Description:")
        const rcMatch =
          /^(Root\s*Cause\s*\/\s*Task\s*Description|Task\s*Description|Root\s*Cause)\s*:/i.exec(
            cleanLine
          );
        if (rcMatch) {
          currentCase.root_cause = cleanLine.slice(rcMatch[0].length).trim();
          const rcKey = rcMatch[1].toLowerCase().replace(/\s+/g, "");
          currentCase.root_cause_label = rcKey.includes("/")
            ? "Root Cause / Task Description"
            : rcKey.startsWith("task")
              ? "Task Description"
              : "Root Cause";
          activeField = "root_cause";
          continue;
        }
        // Fixes / Solution (or both, e.g. "Fixes / Solution:")
        const fxMatch = /^(Fix(?:es)?\s*\/\s*Solutions?|Solutions?|Fix(?:es)?)\s*:/i.exec(
          cleanLine
        );
        if (fxMatch) {
          currentCase.fixes = cleanLine.slice(fxMatch[0].length).trim();
          const fxKey = fxMatch[1].toLowerCase().replace(/\s+/g, "");
          currentCase.fixes_label = fxKey.includes("/")
            ? "Fixes / Solution"
            : fxKey.startsWith("solution")
              ? "Solution"
              : "Fixes";
          activeField = "fixes";
          continue;
        }
        if (/^Report\s*ID\s*:/i.test(cleanLine)) {
          currentCase.report_id = cleanLine.replace(/^Report\s*ID\s*:/i, "").trim();
          activeField = null;
          continue;
        }
        if (/^Report\s*Name\s*:/i.test(cleanLine)) {
          currentCase.report_name = cleanLine.replace(/^Report\s*Name\s*:/i, "").trim();
          activeField = null;
          continue;
        }
        if (/^Notes?\s*:/i.test(cleanLine)) {
          currentCase.notes = cleanLine.replace(/^Notes?\s*:/i, "").trim();
          activeField = "notes";
          continue;
        }

        // Continuation line for multi-line Root Cause / Fixes / Notes
        if (activeField === "root_cause") {
          currentCase.root_cause = `${currentCase.root_cause}\n${line}`.trim();
        } else if (activeField === "fixes") {
          currentCase.fixes = `${currentCase.fixes}\n${line}`.trim();
        } else if (activeField === "notes") {
          currentCase.notes = `${currentCase.notes ?? ""}\n${line}`.trim();
        }
      }
    }

    flushCase();
    flushCust();

    if (!clientName) warnings.push("Missing Client Name");
    if (cases.length === 0) warnings.push("No CASE entries detected");

    results.push({
      rawHeader,
      clientName,
      acuVersion,
      instanceText,
      releaseDate,
      devName,
      cases,
      customizations,
      warnings,
    });
  }

  return results;
}

/**
 * Parses a pasted combined case header line such as:
 * "CASE008236 - To display all serial of transferred items..."
 * or multi-line "Cases\nCASE008236 - ..." into its Case Number and Title.
 */
export function parseCaseHeaderInput(
  raw: string
): { caseNumber: string; title: string } | null {
  const lines = raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length > 0 && /^cases:?$/i.test(lines[0])) {
    lines.shift();
  }

  if (lines.length === 0) return null;

  const normalized = stripFormatting(lines.join(" "));
  const match =
    /^([A-Za-z]{2,10}(?:[-_]\d+|\d+))\s*(?:[-–—|:]\s+|\s[-–—|]\s*)(.+)$/.exec(
      normalized
    );

  if (!match) return null;

  const caseNumber = match[1].trim();
  const title = match[2].trim();
  if (!caseNumber || !title) return null;

  return { caseNumber, title };
}
