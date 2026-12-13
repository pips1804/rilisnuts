import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { MissingServerKeyError } from "@/lib/supabase-server";
import {
  createAcumaticaVersion,
  createDeveloper,
  createNoteSnippet,
  deleteAcumaticaVersion,
  deleteClientInstance,
  deleteDeveloper,
  deleteNoteSnippet,
  deleteReleaseNote,
  exportAllWorkspaceData,
  fetchAcumaticaVersions,
  fetchAppSettings,
  fetchClientsWithCounts,
  fetchDevelopers,
  fetchJODailyLog,
  fetchLatestCustomizationVersion,
  fetchNoteSnippets,
  fetchReleaseNoteById,
  fetchReleaseNotes,
  findDuplicateCases,
  saveJODailyLog,
  saveReleaseNote,
  searchSimilarCases,
  setDefaultAcumaticaVersion,
  updateAppSettings,
  upsertClient,
  upsertClientInstance,
} from "@/lib/server-queries";
import type { GCFormat, JORow, ReleaseNoteFilters, SaveReleaseNotePayload } from "@/types/app";

interface DataRequestBody {
  action?: string;
  payload?: Record<string, unknown>;
}

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const session = await verifySessionToken(token);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.id;
    const body = (await request.json()) as DataRequestBody;
    const action = body.action;
    const p = body.payload ?? {};

    let data: unknown;

    switch (action) {
      case "fetchClientsWithCounts":
        data = await fetchClientsWithCounts(
          userId,
          Boolean(p.includeArchived)
        );
        break;
      case "fetchReleaseNotes":
        data = await fetchReleaseNotes(
          userId,
          (p.filters as ReleaseNoteFilters | undefined) ?? {}
        );
        break;
      case "fetchReleaseNoteById":
        data = await fetchReleaseNoteById(userId, String(p.id ?? ""));
        break;
      case "saveReleaseNote":
        data = await saveReleaseNote(userId, p.data as SaveReleaseNotePayload);
        break;
      case "deleteReleaseNote":
        await deleteReleaseNote(userId, String(p.id ?? ""));
        data = null;
        break;
      case "fetchLatestCustomizationVersion":
        data = await fetchLatestCustomizationVersion(
          userId,
          String(p.clientId ?? ""),
          String(p.customizationName ?? "")
        );
        break;
      case "searchSimilarCases":
        data = await searchSimilarCases(
          userId,
          String(p.query ?? ""),
          p.excludeNoteId ? String(p.excludeNoteId) : undefined
        );
        break;
      case "findDuplicateCases":
        data = await findDuplicateCases(
          userId,
          String(p.caseNumber ?? ""),
          p.excludeNoteId ? String(p.excludeNoteId) : undefined
        );
        break;
      case "fetchAcumaticaVersions":
        data = await fetchAcumaticaVersions(userId);
        break;
      case "createAcumaticaVersion":
        data = await createAcumaticaVersion(
          userId,
          String(p.version ?? ""),
          Boolean(p.isDefault)
        );
        break;
      case "setDefaultAcumaticaVersion":
        await setDefaultAcumaticaVersion(userId, String(p.id ?? ""));
        data = null;
        break;
      case "deleteAcumaticaVersion":
        await deleteAcumaticaVersion(userId, String(p.id ?? ""));
        data = null;
        break;
      case "fetchDevelopers":
        data = await fetchDevelopers(userId);
        break;
      case "createDeveloper":
        data = await createDeveloper(userId, String(p.name ?? ""));
        break;
      case "deleteDeveloper":
        await deleteDeveloper(userId, String(p.id ?? ""));
        data = null;
        break;
      case "fetchAppSettings":
        data = await fetchAppSettings(userId);
        break;
      case "updateAppSettings":
        data = await updateAppSettings(
          userId,
          p.patch as { default_dev_name: string; default_gc_format: GCFormat }
        );
        break;
      case "upsertClient":
        data = await upsertClient(
          userId,
          p.data as {
            id?: string;
            name: string;
            jo_client_name?: string | null;
            default_acu_version?: string | null;
            is_active?: boolean;
          }
        );
        break;
      case "upsertClientInstance":
        data = await upsertClientInstance(
          userId,
          p.data as {
            id?: string;
            client_id: string;
            label: string;
            url: string;
          }
        );
        break;
      case "deleteClientInstance":
        await deleteClientInstance(userId, String(p.id ?? ""));
        data = null;
        break;
      case "fetchJODailyLog":
        data = await fetchJODailyLog(userId, String(p.logDate ?? ""));
        break;
      case "saveJODailyLog":
        data = await saveJODailyLog(
          userId,
          String(p.logDate ?? ""),
          (p.rows as JORow[] | undefined) ?? [],
          String(p.description ?? "")
        );
        break;
      case "fetchNoteSnippets":
        data = await fetchNoteSnippets(userId);
        break;
      case "createNoteSnippet":
        data = await createNoteSnippet(
          userId,
          p.data as { label: string; root_cause: string; fixes: string }
        );
        break;
      case "deleteNoteSnippet":
        await deleteNoteSnippet(userId, String(p.id ?? ""));
        data = null;
        break;
      case "exportAllWorkspaceData":
        data = await exportAllWorkspaceData(userId);
        break;
      default:
        return NextResponse.json(
          { error: `Unknown data action: ${String(action)}` },
          { status: 400 }
        );
    }

    return NextResponse.json({ data });
  } catch (err) {
    if (err instanceof MissingServerKeyError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const message =
      err instanceof Error ? err.message : "Database operation failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
