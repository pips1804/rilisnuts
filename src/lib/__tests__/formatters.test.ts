import test from "node:test";
import assert from "node:assert/strict";
import {
  formatGCDate,
  formatReleaseNoteForGC,
} from "../gc-formatter";
import {
  buildJODescriptionBlock,
  buildJORowsFromNotes,
  calculateHours,
  formatDateRangeAsCSV,
  formatDateRangeAsMarkdown,
  formatJORowsAsTSV,
} from "../jo-formatter";
import { parseCaseHeaderInput, parseLegacyReleaseNotes } from "../legacy-parser";
import type { ReleaseNoteFull } from "../../types/app";

test("formatGCDate converts YYYY-MM-DD to MM-DD-YYYY", () => {
  assert.equal(formatGCDate("2026-12-11"), "12-11-2026");
  assert.equal(formatGCDate("2026-01-05"), "01-05-2026");
});

test("formatReleaseNoteForGC renders exact Viber format and omits empty Report ID", () => {
  const output = formatReleaseNoteForGC(
    {
      clientName: "OFC",
      acuVersion: "2026R1 26.101.0225",
      instances: [
        { label: "Sandbox", url: "https://ofc-sandbox-26-1.acumatica.com/" },
      ],
      releaseDate: "2026-12-11",
      devName: "JP",
      cases: [
        {
          case_number: "CASE008231",
          title: "PROD 26R1: ALPHALIST OF W/HOLDING TAX",
          root_cause:
            'Outdated version of the Other Business Partner table causing error "Cannot resolve the table name: [OtherBP.OtherBusinessTable]"',
          fixes: "Reload the Other Business Partner table",
          report_id: "BR1601EY and BR1601ES",
          sort_order: 0,
        },
      ],
    },
    "viber"
  );

  assert.equal(
    output,
    [
      "*-Release Note-*",
      "Client Name: *OFC*",
      "Acu Version: 2026R1 26.101.0225",
      "Instance: Sandbox (https://ofc-sandbox-26-1.acumatica.com/)",
      "Release date: 12-11-2026",
      "Dev: *JP*",
      "",
      "*CASE008231* - PROD 26R1: ALPHALIST OF W/HOLDING TAX",
      '*Root Cause:* Outdated version of the Other Business Partner table causing error "Cannot resolve the table name: [OtherBP.OtherBusinessTable]"',
      "*Fixes:* Reload the Other Business Partner table",
      "*Report ID:* BR1601EY and BR1601ES",
    ].join("\n")
  );

  // Without Report ID, Report Name, or Notes
  const withoutReport = formatReleaseNoteForGC(
    {
      clientName: "TW",
      acuVersion: "2026R1 26.101.0225",
      instances: [
        { label: "On Prem", url: "https://tw-onprem.local/" },
        { label: "Sandbox", url: "https://tw-sandbox.acumatica.com/" },
      ],
      releaseDate: "2026-12-12",
      devName: "JP",
      cases: [
        {
          case_number: "CASE009001",
          title: "FIX TAX RATE",
          root_cause: "Missing tax zone mapping",
          fixes: "Updated tax zone configuration",
          report_id: "",
          sort_order: 0,
        },
      ],
      customizations: [
        {
          customization_name: "TW Customization",
          version_before: "26.01.001",
          version_deployed: "26.01.002",
          changelog: [{ version: "26.01.002", changes: ["Added tax zone handler"] }],
          sort_order: 0,
        },
      ],
    },
    "markdown"
  );

  assert.ok(withoutReport.includes("**-Release Note-**"));
  assert.ok(withoutReport.includes("**CASE009001** - FIX TAX RATE"));
  assert.ok(
    withoutReport.includes(
      "Instance: On Prem (https://tw-onprem.local/) and Sandbox (https://tw-sandbox.acumatica.com/)"
    )
  );
  assert.ok(!withoutReport.includes("Report ID:"));
  assert.ok(withoutReport.includes("**Customization:** TW Customization"));
  assert.ok(withoutReport.includes("- Added tax zone handler"));

  const plain = formatReleaseNoteForGC(
    {
      clientName: "OFC",
      acuVersion: "2026R1",
      instances: [],
      releaseDate: "2026-12-12",
      devName: "JP",
      cases: [
        {
          case_number: "CASE001",
          title: "TEST",
          root_cause: "Cause",
          fixes: "Fix",
          sort_order: 0,
        },
      ],
    },
    "plain"
  );
  assert.ok(plain.includes("CASE001 - TEST"));
  assert.ok(!plain.includes("*"));
});

test("JO formatter groups by client, calculates hours, and builds detailed description", () => {
  assert.equal(calculateHours("09:00", "12:30"), 3.5);
  assert.equal(calculateHours("14:00", "13:00"), 0);

  const sampleNote: ReleaseNoteFull = {
    id: "n1",
    client_id: "c1",
    acu_version: "2026R1 26.101.0225",
    release_date: "2026-12-12",
    dev_name: "JP",
    status: "published",
    created_at: "",
    updated_at: "",
    client: {
      id: "c1",
      name: "OFC",
      jo_client_name: "Oversea Feeds Corporation",
      default_acu_version: "2026R1 26.101.0225",
      is_active: true,
      created_at: "",
      updated_at: "",
      user_id: null,
    },
    clients: [
      {
        id: "c1",
        name: "OFC",
        jo_client_name: "Oversea Feeds Corporation",
        default_acu_version: "2026R1 26.101.0225",
        is_active: true,
        created_at: "",
        updated_at: "",
        user_id: null,
      },
    ],
    instances: [],
    cases: [
      {
        id: "case1",
        case_number: "CASE008231",
        title: "PROD 26R1: ALPHALIST OF W/HOLDING TAX",
        root_cause: "Outdated table",
        fixes: "Reloaded the Other Business Partner table",
        report_id: "BR1601EY, BR1601ES",
        service_nature: "Support",
        service_type: "Development",
        sort_order: 0,
      },
    ],
    customizations: [],
  };

  const rows = buildJORowsFromNotes([sampleNote]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].clientName, "Oversea Feeds Corporation");
  assert.equal(rows[0].serviceNature, "Support");
  assert.ok(rows[0].workDescription.includes("CASE008231"));

  const block = buildJODescriptionBlock(rows, [sampleNote]);
  assert.ok(block.includes("CASE008231 – PROD 26R1: ALPHALIST OF W/HOLDING TAX"));
  assert.ok(block.includes("(Report ID: BR1601EY, BR1601ES)."));

  rows[0].startTime = "09:00";
  rows[0].endTime = "11:00";
  rows[0].hours = 2;
  const tsv = formatJORowsAsTSV(rows);
  assert.ok(tsv.includes("Oversea Feeds Corporation\t"));
  assert.ok(tsv.includes("\t2"));
});

test("parseLegacyReleaseNotes parses Release Note text blocks", () => {
  const raw = `*-Release Note-*
Client Name: *OFC*
Acu Version: 2026R1 26.101.0225
Instance: Sandbox (https://ofc-sandbox-26-1.acumatica.com/)
Release date: 12-11-2026
Dev: *JP*

CASE008231 - PROD 26R1: ALPHALIST OF W/HOLDING TAX
*Root Cause:* Outdated table
*Fixes:* Reload table
*Report ID:* BR1601EY and BR1601ES`;

  const parsed = parseLegacyReleaseNotes(raw);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].clientName, "OFC");
  assert.equal(parsed[0].releaseDate, "2026-12-11");
  assert.equal(parsed[0].devName, "JP");
  assert.equal(parsed[0].cases.length, 1);
  assert.equal(parsed[0].cases[0].case_number, "CASE008231");
  assert.equal(parsed[0].cases[0].report_id, "BR1601EY and BR1601ES");
  assert.equal(parsed[0].warnings.length, 0);
});

test("custom section labels (Task Description / Solution / Both) round-trip through GC and parser", () => {
  const gc = formatReleaseNoteForGC(
    {
      clientName: "Besterm",
      acuVersion: "2026R1",
      instances: [],
      releaseDate: "2026-12-14",
      devName: "JP",
      cases: [
        {
          case_number: "CASE007934",
          title: "Net Price per Piece on printouts",
          root_cause: "Client requested net price per piece",
          fixes: "Updated the Sales Quote printout",
          root_cause_label: "Task Description",
          fixes_label: "Solution",
          sort_order: 0,
        },
        {
          case_number: "CASE008003",
          title: "Less Withholding Tax line",
          root_cause: "Missing line",
          fixes: "Added line",
          root_cause_label: "Root Cause / Task Description",
          fixes_label: "Fixes / Solution",
          sort_order: 1,
        },
        {
          case_number: "CASE008004",
          title: "Default labels",
          root_cause: "Cause",
          fixes: "Fix",
          root_cause_label: "bogus",
          sort_order: 2,
        },
      ],
    },
    "viber"
  );

  assert.ok(gc.includes("*Task Description:* Client requested net price per piece"));
  assert.ok(gc.includes("*Solution:* Updated the Sales Quote printout"));
  assert.ok(gc.includes("*Root Cause / Task Description:* Missing line"));
  assert.ok(gc.includes("*Fixes / Solution:* Added line"));
  // Unknown / missing labels fall back to the defaults
  assert.ok(gc.includes("*Root Cause:* Cause"));
  assert.ok(gc.includes("*Fixes:* Fix"));

  const parsed = parseLegacyReleaseNotes(gc);
  assert.equal(parsed.length, 1);
  const [a, b, c] = parsed[0].cases;
  assert.equal(a.root_cause, "Client requested net price per piece");
  assert.equal(a.root_cause_label, "Task Description");
  assert.equal(a.fixes, "Updated the Sales Quote printout");
  assert.equal(a.fixes_label, "Solution");
  assert.equal(b.root_cause_label, "Root Cause / Task Description");
  assert.equal(b.fixes_label, "Fixes / Solution");
  assert.equal(c.root_cause_label, "Root Cause");
  assert.equal(c.fixes_label, "Fixes");
  assert.equal(parsed[0].warnings.length, 0);
});

test("multi-client release notes format combined Client Name in GC and JO", () => {
  const gc = formatReleaseNoteForGC(
    {
      clientName: "OFC",
      clientNames: ["OFC", "Parkmall"],
      acuVersion: "2026R1 26.101.0225",
      instances: [{ label: "On Prem", url: "https://acu.apptech-digital.com/ofc26r1" }],
      releaseDate: "2026-10-30",
      devName: "JP",
      cases: [
        {
          case_number: "CASE007954",
          title: "Process Rebates Accumulated",
          root_cause: "Graph cannot be created",
          fixes: "Change path of view in TS file",
          sort_order: 0,
        },
      ],
    },
    "viber"
  );
  assert.ok(gc.includes("Client Name: *OFC / Parkmall*"));

  const combinedNote: ReleaseNoteFull = {
    id: "n-combined",
    client_id: "c-ofc",
    acu_version: "2026R1 26.101.0225",
    release_date: "2026-10-30",
    dev_name: "JP",
    status: "published",
    created_at: "",
    updated_at: "",
    client: {
      id: "c-ofc",
      name: "OFC",
      jo_client_name: "Oversea Feeds Corporation",
      default_acu_version: "2026R1 26.101.0225",
      is_active: true,
      created_at: "",
      updated_at: "",
      user_id: null,
    },
    clients: [
      {
        id: "c-ofc",
        name: "OFC",
        jo_client_name: "Oversea Feeds Corporation",
        default_acu_version: "2026R1 26.101.0225",
        is_active: true,
        created_at: "",
        updated_at: "",
        user_id: null,
      },
      {
        id: "c-pm",
        name: "Parkmall",
        jo_client_name: "Golden Great Value Properties Inc (Parkmall)",
        default_acu_version: "2026R1 26.101.0225",
        is_active: true,
        created_at: "",
        updated_at: "",
        user_id: null,
      },
    ],
    instances: [],
    cases: [
      {
        case_number: "CASE007954",
        title: "Process Rebates Accumulated",
        root_cause: "Graph error",
        fixes: "Updated view path",
        sort_order: 0,
      },
    ],
    customizations: [],
  };

  const joRows = buildJORowsFromNotes([combinedNote]);
  assert.equal(joRows.length, 1);
  assert.equal(
    joRows[0].clientName,
    "Oversea Feeds Corporation / Golden Great Value Properties Inc (Parkmall)"
  );
});

test("parseCaseHeaderInput splits pasted CASE number and title strings", () => {
  const exact = parseCaseHeaderInput(
    "CASE008236 - To display all serial of transferred items in Inventory Transfer IN and OUT forms and remove the word CHASSIS no."
  );
  assert.deepEqual(exact, {
    caseNumber: "CASE008236",
    title:
      "To display all serial of transferred items in Inventory Transfer IN and OUT forms and remove the word CHASSIS no.",
  });

  const withBreadcrumb = parseCaseHeaderInput(
    "Cases\nCASE008236 - To display all serial of transferred items"
  );
  assert.deepEqual(withBreadcrumb, {
    caseNumber: "CASE008236",
    title: "To display all serial of transferred items",
  });

  const hyphenated = parseCaseHeaderInput("CASE-008236 – Fix report");
  assert.deepEqual(hyphenated, {
    caseNumber: "CASE-008236",
    title: "Fix report",
  });

  const colon = parseCaseHeaderInput("CR000456: Update layout");
  assert.deepEqual(colon, {
    caseNumber: "CR000456",
    title: "Update layout",
  });

  assert.equal(parseCaseHeaderInput("CASE008236"), null);
  assert.equal(
    parseCaseHeaderInput("PROD 26R1: ALPHALIST OF W/HOLDING TAX"),
    null
  );
});

test("formatDateRangeAsMarkdown and formatDateRangeAsCSV summarize date ranges safely", () => {
  const sample: ReleaseNoteFull[] = [
    {
      id: "r1",
      client_id: "c1",
      acu_version: "2026R1 26.101.0225",
      release_date: "2026-12-12",
      dev_name: "JP",
      status: "published",
      created_at: "",
      updated_at: "",
      client: {
        id: "c1",
        name: "OFC",
        jo_client_name: "Oversea Feeds Corporation",
        default_acu_version: "2026R1",
        is_active: true,
        created_at: "",
        updated_at: "",
        user_id: null,
      },
      clients: [
        {
          id: "c1",
          name: "OFC",
          jo_client_name: "Oversea Feeds Corporation",
          default_acu_version: "2026R1",
          is_active: true,
          created_at: "",
          updated_at: "",
          user_id: null,
        },
      ],
      instances: [
        {
          id: "i1",
          client_id: "c1",
          label: "Prod",
          url: "https://ofc.acumatica.com/",
          created_at: "",
        },
      ],
      cases: [
        {
          case_number: "CASE008231",
          title: 'FIX "QUOTED", REPORT',
          root_cause: "Outdated table",
          fixes: "Reloaded table",
          report_id: "BR1601EY",
          sort_order: 0,
        },
      ],
      customizations: [],
    },
  ];

  const md = formatDateRangeAsMarkdown(sample);
  assert.ok(md.includes("## 12-12-2026"));
  assert.ok(md.includes("**Oversea Feeds Corporation** (Prod)"));
  assert.ok(md.includes("`CASE008231`"));

  const csv = formatDateRangeAsCSV(sample);
  assert.ok(csv.includes('"FIX ""QUOTED"", REPORT"'));
  assert.ok(csv.includes("CASE008231"));
});

test("buildJORowsFromNotes preserves all Acumatica Service Nature and Service Type options and falls back cleanly", () => {
  const mkNote = (
    id: string,
    clientId: string,
    clientName: string,
    serviceNature: string,
    serviceType: string
  ): ReleaseNoteFull => ({
    id,
    client_id: clientId,
    acu_version: "2026R1",
    release_date: "2026-12-14",
    dev_name: "JP",
    status: "published",
    created_at: "",
    updated_at: "",
    client: {
      id: clientId,
      name: clientName,
      jo_client_name: clientName,
      default_acu_version: "2026R1",
      is_active: true,
      created_at: "",
      updated_at: "",
      user_id: null,
    },
    clients: [
      {
        id: clientId,
        name: clientName,
        jo_client_name: clientName,
        default_acu_version: "2026R1",
        is_active: true,
        created_at: "",
        updated_at: "",
        user_id: null,
      },
    ],
    instances: [],
    cases: [
      {
        case_number: "CASE009100",
        title: "Update report",
        root_cause: "Cause",
        fixes: "Updated report",
        service_nature: serviceNature,
        service_type: serviceType,
        sort_order: 0,
      },
    ],
    customizations: [],
  });

  const rows = buildJORowsFromNotes([
    mkNote("n1", "c1", "Client A", "Education", "On Site Support"),
    mkNote("n2", "c2", "Client B", "Sales", "Meeting"),
    mkNote("n3", "c3", "Client C", "UnknownNature", "UnknownType"),
  ]);

  assert.equal(rows.length, 3);
  assert.equal(rows[0].serviceNature, "Education");
  assert.equal(rows[0].serviceType, "On Site Support");
  assert.equal(rows[1].serviceNature, "Sales");
  assert.equal(rows[1].serviceType, "Meeting");
  assert.equal(rows[2].serviceNature, "Support");
  assert.equal(rows[2].serviceType, "Development");
});
