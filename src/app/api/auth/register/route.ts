import { NextResponse } from "next/server";
import { getSupabaseServer, MissingServerKeyError } from "@/lib/supabase-server";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  validatePassword,
  validateUsername,
} from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    if (process.env.ALLOW_REGISTRATION === "false") {
      return NextResponse.json(
        { error: "New account registration is currently disabled." },
        { status: 403 }
      );
    }

    const ip = getClientIp(request);
    const rate = checkRateLimit(`register:${ip}`, 5, 60 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many registration attempts. Try again in ${rate.retryAfterSeconds}s.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const body = (await request.json()) as {
      username?: string;
      password?: string;
      displayName?: string;
      inviteCode?: string;
    };

    const expectedInvite = process.env.REGISTRATION_INVITE_CODE?.trim();
    if (expectedInvite && (body.inviteCode ?? "").trim() !== expectedInvite) {
      return NextResponse.json(
        { error: "Invalid or missing registration invite code." },
        { status: 403 }
      );
    }

    const userCheck = validateUsername(body.username ?? "");
    if (!userCheck.valid) {
      return NextResponse.json({ error: userCheck.error }, { status: 400 });
    }

    const passCheck = validatePassword(body.password ?? "");
    if (!passCheck.valid) {
      return NextResponse.json({ error: passCheck.error }, { status: 400 });
    }

    const supabaseServer = getSupabaseServer();
    const { data, error } = await supabaseServer.rpc("register_app_user", {
      p_username: userCheck.normalized,
      p_password: body.password!,
      p_display_name: body.displayName?.trim() || undefined,
    });

    if (error) {
      const status = error.message.toLowerCase().includes("taken") ? 409 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }

    const row = Array.isArray(data) ? data[0] : null;
    if (!row) {
      return NextResponse.json(
        { error: "Failed to register account." },
        { status: 500 }
      );
    }

    const sessionUser = {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
    };

    const token = await createSessionToken(sessionUser);
    const response = NextResponse.json({
      user: sessionUser,
      claimedExisting: Boolean(row.claimed_existing),
    });

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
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
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 }
    );
  }
}
