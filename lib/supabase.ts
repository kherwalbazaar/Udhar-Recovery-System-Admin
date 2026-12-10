import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const DEFAULT_SUPABASE_URL = "https://fwzdgblpujqddqdlhpdr.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ3emRnYmxwdWpxZGRxZGxocGRyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NzQwODEsImV4cCI6MjExMjA1MDA4MX0.dRcRSBCyp7MmV7qxBa3ruCo2w8aPtPbOU_smbmyZtGo";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  DEFAULT_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            cache: "no-store",
          }),
      },
    })
  : null;

export function describeSupabaseError(error: unknown, fallback = "Supabase request failed"): string {
  if (!isSupabaseConfigured) {
    return "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.";
  }
  const msg =
    error && typeof error === "object" && "message" in error
      ? String((error as { message?: unknown }).message || "")
      : typeof error === "string"
        ? error
        : "";
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code || "")
      : "";

  if (code === "PGRST205" || code === "42P01" || msg.includes("Could not find the table")) {
    return "Supabase tables missing. Run supabase/online_admin_schema.sql in Supabase SQL Editor.";
  }
  if (code === "42501" || msg.toLowerCase().includes("row-level security")) {
    return "Supabase RLS policy blocked this operation. Re-run the RLS policy block in supabase/online_admin_schema.sql.";
  }
  return msg || fallback;
}
