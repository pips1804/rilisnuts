import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export class MissingServerKeyError extends Error {
  constructor() {
    super(
      "Server database key is missing. Add SUPABASE_SECRET_KEY to .env.local (from Supabase Dashboard -> Project Settings -> API Keys)."
    );
    this.name = "MissingServerKeyError";
  }
}

let cachedServerClient: SupabaseClient<Database> | null = null;

/**
 * Lazy server-only Supabase client using SUPABASE_SECRET_KEY (or legacy service role key).
 * Throws MissingServerKeyError inside request handlers if the env var is not configured yet,
 * so static `next build` succeeds cleanly.
 */
export function getSupabaseServer(): SupabaseClient<Database> {
  if (cachedServerClient) return cachedServerClient;

  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const secretKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL in environment.");
  }
  if (!secretKey) {
    throw new MissingServerKeyError();
  }

  cachedServerClient = createClient<Database>(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedServerClient;
}
