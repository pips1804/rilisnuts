import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  verifySessionToken,
} from "@/lib/auth";
import { getSupabaseServer, MissingServerKeyError } from "@/lib/supabase-server";

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const session = await verifySessionToken(token);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as { displayName?: string };
    const displayName = (body.displayName ?? "").trim();
    if (!displayName || displayName.length > 64) {
      return NextResponse.json(
        { error: "Display name must be 1–64 characters." },
        { status: 400 }
      );
    }

    const supabaseServer = getSupabaseServer();
    const { data, error } = await supabaseServer.rpc("update_app_user_profile", {
      p_user_id: session.id,
      p_display_name: displayName,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const row = Array.isArray(data) ? data[0] : null;
    if (!row) {
      return NextResponse.json(
        { error: "Account not found." },
        { status: 404 }
      );
    }

    const updatedUser = {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
    };

    const nextToken = await createSessionToken(updatedUser);
    const response = NextResponse.json({ user: updatedUser });
    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: nextToken,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });

    return response;
  } catch (err) {
    if (err instanceof MissingServerKeyError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update profile" },
      { status: 400 }
    );
  }
}
